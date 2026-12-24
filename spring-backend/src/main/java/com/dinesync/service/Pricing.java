package com.dinesync.service;

import static com.dinesync.model.Domain.*;
import java.util.*;
import java.util.function.ToLongFunction;
import org.springframework.stereotype.Component;

@Component
public class Pricing {
    private long rate(long paise, int basisPoints) {
        return (Math.multiplyExact(paise, basisPoints) + 5000) / 10000;
    }

    public Line price(Item item, Venue venue) {
        if (!item.available() || item.qty() < 1 || item.price() <= 0)
            throw new IllegalArgumentException("Invalid item or quantity");
        long extras = item.choices().stream().mapToLong(Choice::price).sum();
        long gross = (item.price() + extras) * item.qty();
        long discount = rate(gross, item.discount());
        long net = gross - discount;
        long tax = rate(net, venue.tax()), service = rate(net, venue.service());
        return new Line(item, extras, gross, discount, tax, service, net + tax + service);
    }

    public long sum(List<Line> lines, ToLongFunction<Line> field) {
        return lines.stream().mapToLong(field).sum();
    }

    // Stable join order determines who receives an indivisible paise.
    private void divide(Map<String, Long> amounts, long total) {
        int count = amounts.size(), index = 0;
        for (var entry : amounts.entrySet())
            entry.setValue(entry.getValue() + total / count + (index++ < total % count ? 1 : 0));
    }

    public List<Share> allocate(List<Line> lines, Split split, List<Payment> payments) {
        Map<String,Long> amounts = new LinkedHashMap<>();
        for (Guest g : split.guests()) amounts.put(g.id(), 0L);
        if (amounts.isEmpty() || !amounts.containsKey(split.owner()) || amounts.size() != split.guests().size())
            throw new IllegalArgumentException("Check table participants");
        long total = sum(lines, Line::total);
        switch (split.mode()) {
            case FULL -> amounts.put(split.owner(), total);
            case EQUAL -> divide(amounts, total);
            case ITEMS -> {
                long shared = 0;
                for (Line line : lines) {
                    if (line.item().shared()) shared += line.total();
                    else if (!amounts.containsKey(line.item().owner())) throw new IllegalArgumentException("Unknown diner");
                    else amounts.merge(line.item().owner(), line.total(), Long::sum);
                }
                divide(amounts, shared);
            }
        }
        return split.guests().stream().map(g -> new Share(g.id(), g.name(), amounts.get(g.id()),
            payments.stream().filter(p -> p.result() == Result.SUCCESS && p.owner().equals(g.id()))
                .mapToLong(Payment::amount).sum())).toList();
    }
}
