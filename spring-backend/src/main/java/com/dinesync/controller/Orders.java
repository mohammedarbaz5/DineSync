package com.dinesync.controller;

import static com.dinesync.model.Domain.*;
import com.dinesync.service.*;
import jakarta.validation.Valid;
import java.time.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;

@RestController
@RequestMapping("/internal")
public record Orders(Ledger ledger, Reports reports, Invoice invoice) {
    @PostMapping("/orders")
    Order create(@Valid @RequestBody Create input) { return ledger.place(input,Instant.now()); }

    @GetMapping("/orders")
    List<Order> list(@RequestParam(required=false) String session, @RequestParam(required=false) String table,
                     @RequestParam(required=false) String status, @RequestParam(required=false) String search,
                     @RequestParam(required=false) Instant from, @RequestParam(required=false) Instant until,
                     @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="50") int size) {
        return reports.orders(session,table,status,search,from,until,page,size);
    }

    @PatchMapping("/orders/{id}")
    Order advance(@PathVariable String id,@Valid @RequestBody Change change) {
        return ledger.advance(id,change,Instant.now());
    }
    @GetMapping("/bills/{session}")
    Bill bill(@PathVariable String session) { return ledger.bill(session); }

    @PostMapping("/bills/{session}/split")
    Bill split(@PathVariable String session,@Valid @RequestBody Split split) { return ledger.split(session,split); }

    @PostMapping("/bills/{session}/payments")
    Payment pay(@PathVariable String session,@Valid @RequestBody Charge charge) {
        return ledger.charge(session,charge,Instant.now());
    }
    @GetMapping(value="/invoices/{session}",produces="application/pdf")
    ResponseEntity<byte[]> download(@PathVariable String session) throws java.io.IOException {
        var b = ledger.bill(session);
        if (b==null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().body(invoice.render(b));
    }
    @GetMapping("/analytics")
    Map<String,Object> analytics(@RequestParam Instant from,@RequestParam Instant until,@RequestParam String zone) {
        return reports.analytics(from,until,ZoneId.of(zone));
    }
}
