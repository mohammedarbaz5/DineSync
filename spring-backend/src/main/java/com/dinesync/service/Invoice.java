package com.dinesync.service;

import static com.dinesync.model.Domain.*;
import java.io.*;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.stereotype.Component;

@Component
public class Invoice {
    private String money(long value) { return "INR %d.%02d".formatted(value/100,value%100); }
    public byte[] render(Bill bill) throws IOException {
        var lines = new ArrayList<String>();
        lines.add("DineSync   /   DEMO INVOICE   /   " + bill.invoice());
        lines.add(bill.venue().name() + "  |  " + bill.venue().address());
        lines.add("Table " + bill.table() + "   " + bill.updatedAt().atZone(java.time.ZoneId.of(bill.venue().zone())));
        for (var o : bill.orders()) {
            if (!o.eligible()) continue;
            lines.add(o.number());
            for (var l : o.lines()) {
                lines.add(l.item().qty()+" x "+l.item().name()+" @ "+money(l.item().price())+"  + extras "+money(l.extras()));
                lines.add("    Discount "+money(l.discount())+"   Tax "+money(l.tax())+"   Total "+money(l.total()));
            }
        }
        lines.add("Subtotal "+money(bill.subtotal())+"   Discounts "+money(bill.discount()));
        lines.add("Illustrative tax "+money(bill.tax())+"   Service "+money(bill.service()));
        lines.add("Grand total "+money(bill.total()));
        bill.payments().forEach(p -> lines.add(p.method()+"   "+p.result()+"   "+money(p.amount())+"   "+p.createdAt()));
        lines.add("Paid "+money(bill.paid())+"     Due "+money(bill.total()-bill.paid())+
            (bill.total()==bill.paid()?"   SETTLED":"   OPEN"));
        lines.add("All payments simulated. For demonstration only.");
        try (var doc = new PDDocument(); var out = new ByteArrayOutputStream()) {
            var font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            var wrapped = lines.stream().flatMap(l -> Arrays.stream(l.replaceAll("[^ -~]","?").split("(?<=\\G.{82})"))).toList();
            for (int start=0;start<wrapped.size();start+=36) {
                var page = new PDPage(); doc.addPage(page);
                try (var stream = new PDPageContentStream(doc,page)) {
                    stream.beginText(); stream.newLineAtOffset(42,740);
                    for (int i=start;i<Math.min(start+36,wrapped.size());i++) {
                        stream.setFont(font,i==0?16:10);
                        stream.showText(wrapped.get(i)); stream.newLineAtOffset(0,-19);
                    }
                    stream.endText();
                }
            }
            doc.save(out);
            return out.toByteArray();
        }
    }
}
