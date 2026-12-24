package com.dinesync.service;

import static com.dinesync.model.Domain.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;
import static org.springframework.data.mongodb.core.query.Query.query;
import java.time.*;
import java.util.*;
import java.util.stream.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
public class Reports {
    private final MongoTemplate db;
    private final String restaurant;

    public Reports(MongoTemplate db, @Value("${dinesync.restaurant}") String restaurant) {
        this.db = db; this.restaurant = restaurant;
    }
    public List<Order> orders(String session, String table, String status, String search, Instant from,
                              Instant until, int page, int size) {
        var c = where("restaurant").is(restaurant);
        if (session != null) c.and("session").is(session);
        if (table != null) c.and("table").is(table);
        if ("ACTIVE".equals(status)) c.and("status").in(Status.PLACED,Status.ACCEPTED,Status.PREPARING,Status.READY);
        else if (status != null) c.and("status").is(Status.valueOf(status));
        if (search != null) c.and("number").regex(java.util.regex.Pattern.quote(search),"i");
        if (from != null && until != null) c.and("createdAt").gte(from).lt(until);
        int limit = Math.clamp(size,1,500);
        return db.find(query(c).with(Sort.by("createdAt").descending()).skip((long)Math.max(0,page)*limit).limit(limit),Order.class);
    }

    public Map<String,Object> analytics(Instant from, Instant until, ZoneId zone) {
        if (from.isAfter(until) || Duration.between(from,until).toDays()>367) throw new IllegalArgumentException();
        var range = query(where("restaurant").is(restaurant).and("createdAt").gte(from).lt(until));
        var orders = db.find(range, Order.class);
        var payments = db.find(range, Payment.class).stream().filter(p -> p.result()==Result.SUCCESS).toList();
        var eligible = orders.stream().filter(Order::eligible).toList();
        Map<String,Long> daily = new TreeMap<>(), volume = new TreeMap<>(), hours = new TreeMap<>(),
            methods = new TreeMap<>(), dishes = new TreeMap<>(), categories = new TreeMap<>(),
            tables = new TreeMap<>(), preparation = new TreeMap<>();
        for (var d = from.atZone(zone).toLocalDate(); d.atStartOfDay(zone).toInstant().isBefore(until); d=d.plusDays(1)) {
            daily.put(d.toString(),0L);
            volume.put(d.toString(),0L);
        }
        for (Payment p : payments) {
            daily.merge(p.createdAt().atZone(zone).toLocalDate().toString(),p.amount(),Long::sum);
            methods.merge(p.method().name(),p.amount(),Long::sum);
        }
        Set<String> diners = new HashSet<>(), visits = new HashSet<>();
        Map<String,LongSummaryStatistics> times = new TreeMap<>();
        for (Order o : orders) {
            var date = o.createdAt().atZone(zone);
            String day = date.toLocalDate().toString();
            volume.merge(day,1L,Long::sum);
            hours.merge("%02d:00".formatted(date.getHour()),1L,Long::sum);
            if (visits.add(o.session())) tables.merge(o.table(),1L,Long::sum);
            o.guests().forEach(g -> diners.add(o.session()+":"+g.id()));
            if (!o.eligible()) continue;
            for (var line : o.lines()) {
                dishes.merge(line.item().name(),(long)line.item().qty(),Long::sum);
                categories.merge(line.item().category(),line.gross()-line.discount(),Long::sum);
            }
            var start = o.events().stream().filter(e->e.status()==Status.PREPARING).findFirst();
            o.events().stream().filter(e->e.status()==Status.READY).findFirst().ifPresent(end ->
                times.computeIfAbsent(day,k -> new LongSummaryStatistics())
                    .accept(Duration.between(start.orElseThrow().at(),end.at()).toSeconds()));
        }
        var all = new LongSummaryStatistics();
        times.forEach((k,v)-> { all.combine(v); preparation.put(k,Math.round(v.getAverage()/60)); });
        var result = new LinkedHashMap<String,Object>();
        result.put("revenue",payments.stream().mapToLong(Payment::amount).sum());
        result.put("orders",orders.size());
        result.put("customers",diners.size());
        result.put("completed",eligible.stream().filter(o->o.status()==Status.SERVED).count());
        result.put("cancelled",orders.size()-eligible.size());
        result.put("average",eligible.isEmpty()?0:eligible.stream().mapToLong(Order::total).sum()/eligible.size());
        result.put("minutes",Math.round(all.getAverage()/60));
        result.put("charts", Map.of("Revenue",daily,"Orders",volume,"Demand by hour",hours,"Payment methods",methods,
            "Dishes sold",dishes,"Category sales",categories,"Table visits",tables,"Prep minutes",preparation));
        return result;
    }
}
