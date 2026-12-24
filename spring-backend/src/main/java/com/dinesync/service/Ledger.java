package com.dinesync.service;

import static com.dinesync.model.Domain.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class Ledger {
    private final MongoTemplate db;
    private final TransactionTemplate tx;
    private final Pricing pricing;
    private final String restaurant;

    public Ledger(MongoTemplate db, TransactionTemplate tx, Pricing pricing,
                  @Value("${dinesync.restaurant}") String restaurant) {
        this.db = db; this.tx = tx; this.pricing = pricing; this.restaurant = restaurant;
    }
    private String code(String prefix, Instant at) {
        return prefix + "-" + at.atZone(ZoneOffset.UTC).getYear() + "-" +
            UUID.randomUUID().toString().substring(0,8).toUpperCase(Locale.ROOT);
    }
    public Bill bill(String id) {
        return db.findOne(query(where("_id").is(id).and("restaurant").is(restaurant)), Bill.class);
    }
    private Bill required(String id) {
        Bill b = bill(id);
        if (b == null) throw new IllegalStateException("Place an order first");
        return b;
    }

    private Bill recalculate(Bill previous, List<Order> orders, List<Payment> payments, Split split, Instant at) {
        Order first = orders.getFirst();
        var lines = orders.stream().filter(Order::eligible).flatMap(o -> o.lines().stream()).toList();
        var shares = pricing.allocate(lines, split, payments);
        return db.save(new Bill(first.session(), restaurant, previous == null ? code("INV",at) : previous.invoice(),
            first.table(), first.venue(), orders, payments, pricing.sum(lines, Line::gross),
            pricing.sum(lines, Line::discount), pricing.sum(lines, Line::tax), pricing.sum(lines, Line::service),
            pricing.sum(lines, Line::total), shares.stream().mapToLong(Share::paid).sum(),
            split.mode(), shares, first.createdAt(), at, previous == null ? null : previous.version()));
    }

    public Order place(Create input, Instant at) {
        return tx.execute(t -> {
            Order existing = db.findById(input.key(), Order.class);
            if (existing != null) {
                if (!existing.restaurant().equals(restaurant) || !existing.submission().equals(input))
                    throw new IllegalStateException("Order key already used");
                return existing;
            }
            Bill b = bill(input.session());
            if (b != null && b.paid() > 0) throw new IllegalStateException("Payment started. Finish this visit first.");
            var owners = input.guests().stream().map(Guest::id).toList();
            if (input.items().stream().anyMatch(i -> !owners.contains(i.owner())))
                throw new IllegalArgumentException("Unknown owner");
            var lines = input.items().stream().map(i -> pricing.price(i,input.venue())).toList();
            int minutes = input.items().stream().mapToInt(Item::minutes).max().orElseThrow();
            var order = db.insert(new Order(input.key(), restaurant, code("DS",at), input.session(), input.table(),
                input.venue(), input.guests(), lines, pricing.sum(lines,Line::total), minutes, Status.PLACED,
                List.of(new Event(Status.PLACED,at,null)), at, at, input.cartVersion(), null));
            var orders = b == null ? new ArrayList<Order>() : new ArrayList<>(b.orders());
            if (orders.size() >= 50) throw new IllegalStateException("Table order limit reached");
            orders.add(order);
            recalculate(b,orders,b == null ? List.of() : b.payments(),new Split(Mode.ITEMS,owners.getFirst(),input.guests()),at);
            return order;
        });
    }

    public static boolean valid(Status from, Status to) {
        return switch (from) {
            case PLACED -> Set.of(Status.ACCEPTED,Status.REJECTED,Status.CANCELLED).contains(to);
            case ACCEPTED -> to == Status.PREPARING;
            case PREPARING -> to == Status.READY;
            case READY -> to == Status.SERVED;
            default -> false;
        };
    }
    private Split current(Bill b) {
        var guests = b.shares().stream().map(s -> new Guest(s.owner(), s.name())).toList();
        String owner = b.shares().stream().filter(s -> s.amount() > 0).findFirst().orElse(b.shares().getFirst()).owner();
        return new Split(b.mode(), owner, guests);
    }
    public Order advance(String id, Change change, Instant at) {
        return tx.execute(t -> {
            var old = db.findById(id,Order.class);
            if (old == null || !old.restaurant().equals(restaurant) || !valid(old.status(),change.status()))
                throw new IllegalStateException("Order changed. Refresh the ticket.");
            if ((change.status() == Status.CANCELLED || change.status() == Status.REJECTED)
                    && (change.reason() == null || change.reason().isBlank()))
                throw new IllegalArgumentException("Reason required");
            var events = new ArrayList<>(old.events());
            events.add(new Event(change.status(),at,change.reason()));
            var next = db.save(new Order(id,restaurant,old.number(),old.session(),old.table(),old.venue(),
                old.guests(),old.lines(),old.total(),old.minutes(),change.status(),events,old.createdAt(),at,
                old.cartVersion(),old.version()));
            Bill b = required(old.session());
            var orders = b.orders().stream().map(o -> o.id().equals(id) ? next : o).toList();
            recalculate(b,orders,b.payments(),current(b),at);
            return next;
        });
    }

    public Bill split(String session, Split split) {
        return tx.execute(t -> {
            Bill b = required(session);
            if (b.paid() > 0) throw new IllegalStateException("Payments have locked the split");
            return recalculate(b,b.orders(),b.payments(),split,Instant.now());
        });
    }
    public Payment charge(String session, Charge charge, Instant at) {
        return tx.execute(t -> {
            var old = db.findById(charge.key(), Payment.class);
            if (old != null) {
                if (!old.restaurant().equals(restaurant) || !old.session().equals(session) || !old.owner().equals(charge.owner()) ||
                    old.amount() != charge.amount() || old.method()!=charge.method() || old.result()!=charge.result())
                    throw new IllegalStateException("Payment key already used");
                return old;
            }
            Bill b = required(session);
            if (b.orders().stream().anyMatch(o -> o.eligible() && o.status()!=Status.SERVED))
                throw new IllegalStateException("Wait for all orders to be served");
            var share = b.shares().stream().filter(s -> s.owner().equals(charge.owner())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown share"));
            if (charge.amount() > share.amount() - share.paid())
                throw new IllegalStateException("Amount exceeds the unpaid share");
            var payment = db.insert(new Payment(charge.key(),restaurant,session,charge.owner(),charge.amount(),
                                                charge.method(),charge.result(),at));
            var payments = new ArrayList<>(b.payments());
            payments.add(payment);
            recalculate(b,b.orders(),payments,current(b),at);
            return payment;
        });
    }
}
