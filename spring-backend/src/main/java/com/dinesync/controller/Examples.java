package com.dinesync.controller;

import static com.dinesync.model.Domain.*;
import com.dinesync.service.Ledger;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.web.bind.annotation.*;

@RestController
@ConditionalOnProperty(name="dinesync.demo",havingValue="true")
@RequestMapping("/internal/demo")
public record Examples(Ledger ledger, MongoTemplate db) {
    public record Sample(@NotNull @Valid Create order,@NotNull Instant at,@Min(0) @Max(4) int steps,
                         @NotNull Method method) {}
    private void guard() {
        if (!"dinesync_demo".equals(db.getDb().getName()) && !"dinesync_test".equals(db.getDb().getName()))
            throw new IllegalStateException("Isolated demo database required");
    }
    @DeleteMapping
    void reset() {
        guard();
        for (var type : List.of(Order.class,Bill.class,Payment.class)) db.remove(new Query(), type);
    }
    @PostMapping
    void sample(@RequestBody @Valid Sample s) {
        guard();
        var o = ledger.place(s.order(),s.at());
        var states = List.of(Status.ACCEPTED,Status.PREPARING,Status.READY,Status.SERVED);
        for (int i=o.events().size()-1;i<s.steps();i++)
            ledger.advance(o.id(),new Change(states.get(i),null),s.at().plusSeconds(new int[]{40,100,100+60*o.minutes(),220+60*o.minutes()}[i]));
        if (s.steps()==4) {
            String owner = o.guests().getFirst().id();
            ledger.charge(o.session(),new Charge(o.id(),owner,o.total(),s.method(),Result.SUCCESS),
                s.at().plusSeconds(600+60L*o.minutes()));
        }
    }
}
