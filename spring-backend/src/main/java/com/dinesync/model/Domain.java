package com.dinesync.model;

import java.time.Instant;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.index.*;
import org.springframework.data.mongodb.core.mapping.Document;

public final class Domain {
    private Domain() {}
    public enum Status { PLACED, ACCEPTED, PREPARING, READY, SERVED, CANCELLED, REJECTED }
    public enum Mode { FULL, EQUAL, ITEMS }
    public enum Method { UPI, CARD, CASH }
    public enum Result { SUCCESS, FAILED, CANCELLED }
    public record Guest(@NotBlank String id, @NotBlank String name) {}
    public record Venue(@NotBlank String name, @NotBlank String address, @Min(0) @Max(5000) int tax,
                        @Min(0) @Max(3000) int service, @NotBlank String zone) {}
    public record Choice(@NotBlank String name, @Min(0) @Max(1000000) long price) {}
    public record Item(@NotBlank String itemId, @NotBlank String owner, @NotBlank String name,
                       @NotBlank String category, @Min(1) @Max(10000000) long price,
                       @Min(0) @Max(10000) int discount, @Min(1) @Max(30) int qty,
                       @Min(1) @Max(240) int minutes, @NotNull List<String> allergens,
                       @NotNull @Size(max=20) List<@Valid Choice> choices,
                       @Size(max=240) String note, boolean shared, @AssertTrue boolean available) {}
    public record Create(@NotBlank String key, @NotBlank String session, @NotBlank String table,
                         @Valid @NotNull Venue venue, @NotEmpty List<@Valid Guest> guests,
                         @NotEmpty @Size(max=100) List<@Valid Item> items, @PositiveOrZero Long cartVersion) {}
    public record Change(@NotNull Status status, @Size(max=200) String reason) {}
    public record Split(@NotNull Mode mode, @NotBlank String owner, @NotEmpty List<@Valid Guest> guests) {}
    public record Charge(@NotBlank String key, @NotBlank String owner, @Positive long amount,
                         @NotNull Method method, @NotNull Result result) {}
    public record Event(Status status, Instant at, String reason) {}
    public record Line(Item item, long extras, long gross, long discount, long tax, long service, long total) {}

    @Document("orders")
    @CompoundIndex(def="{'session':1,'createdAt':-1}")
    public record Order(@Id String id, String restaurant, @Indexed(unique=true) String number,
                         String session, String table, Venue venue, List<Guest> guests, List<Line> lines,
                         long total, int minutes, @Indexed Status status, List<Event> events,
                         @Indexed Instant createdAt, Instant updatedAt, Long cartVersion, @Version Long version) {
        public boolean eligible() { return status != Status.CANCELLED && status != Status.REJECTED; }
        public Create submission() {
            return new Create(id, session, table, venue, guests, lines.stream().map(Line::item).toList(), cartVersion);
        }
    }
    @Document("payments")
    public record Payment(@Id String id, String restaurant, @Indexed String session, String owner,
                           long amount, Method method, Result result, @Indexed Instant createdAt) {}
    public record Share(String owner, String name, long amount, long paid) {}
    @Document("bills")
    public record Bill(@Id String id, String restaurant, @Indexed(unique=true) String invoice,
                        String table, Venue venue, List<Order> orders, List<Payment> payments,
                        long subtotal, long discount, long tax, long service, long total, long paid,
                        Mode mode, List<Share> shares, Instant createdAt, Instant updatedAt,
                        @Version Long version) {}
}
