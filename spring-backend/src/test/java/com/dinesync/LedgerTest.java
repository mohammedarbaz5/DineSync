package com.dinesync;

import static com.dinesync.model.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.dinesync.service.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.transaction.support.*;

class LedgerTest {
    final Pricing pricing = new Pricing();
    final Venue venue = new Venue("Cafe","Hyderabad",500,200,"Asia/Kolkata");
    final List<Guest> guests = List.of(new Guest("a","Ana"),new Guest("b","Ben"),new Guest("c","Cia"));
    final MongoTemplate db = mock(MongoTemplate.class);
    final TransactionTemplate tx = mock(TransactionTemplate.class);
    final Ledger ledger = new Ledger(db,tx,pricing,"demo");
    final Instant now = Instant.now();
    Bill saved;

    Item dish(int qty, boolean shared) {
        return new Item("i","a","Pasta","Mains",9500,1000,qty,12,List.of("Wheat"),
                        List.of(new Choice("Cheese",500)),"",shared,true);
    }
    Create order() { return new Create("k","s","07",venue,guests,List.of(dish(1,false)),1L); }

    @BeforeEach
    void setup() {
        when(tx.execute(any())).thenAnswer(i -> ((TransactionCallback<?>) i.getArgument(0)).doInTransaction(null));
        when(db.insert(any(Order.class))).thenAnswer(i -> i.getArgument(0));
        when(db.insert(any(Payment.class))).thenAnswer(i -> i.getArgument(0));
        when(db.save(any(Bill.class))).thenAnswer(i -> saved=i.getArgument(0));
        when(db.findOne(any(Query.class),eq(Bill.class))).thenAnswer(i -> saved);
    }
    @Test void pricesIncludeOptionsDiscountAndTax() {
        Line line=pricing.price(dish(2,false),venue);
        assertEquals(20000,line.gross());
        assertEquals(2000,line.discount());
        assertEquals(900,line.tax());
        assertEquals(360,line.service());
        assertEquals(19260,line.total());
    }
    @Test void invalidQuantityRejected() {
        assertThrows(IllegalArgumentException.class,()->pricing.price(dish(0,false),venue));
    }
    @Test void oneHundredRupeesSplitExactly() {
        var line=new Line(dish(1,true),0,10000,0,0,0,10000);
        for (var mode : List.of(Mode.EQUAL,Mode.ITEMS))
            assertEquals(List.of(3334L,3333L,3333L),pricing.allocate(List.of(line),
                new Split(mode,"a",guests),List.of()).stream().map(Share::amount).toList());
    }
    @Test void mixedLinesConservePaise() {
        var lines=List.of(pricing.price(dish(1,true),venue), pricing.price(dish(1,false),venue));
        var parts=pricing.allocate(lines,new Split(Mode.ITEMS,"a",guests),List.of());
        assertEquals(12840,parts.getFirst().amount());
        assertEquals(19260,parts.stream().mapToLong(Share::amount).sum());
    }
    @Test void duplicateOrderIsReadOnce() {
        var first=ledger.place(order(),now);
        assertEquals(9630,saved.total());
        when(db.findById("k",Order.class)).thenReturn(first);
        assertSame(first,ledger.place(order(),now));
        verify(db,times(1)).insert(any(Order.class));
    }
    @Test void orderKeyBindsToTheOriginalCartAndItsContents() {
        var first = ledger.place(order(), now);
        when(db.findById("k",Order.class)).thenReturn(first);
        var laterCart = new Create("k","s","07",venue,guests,order().items(),2L);
        var changedQuantity = new Create("k","s","07",venue,guests,List.of(dish(2,false)),1L);
        assertThrows(IllegalStateException.class, () -> ledger.place(laterCart, now));
        assertThrows(IllegalStateException.class, () -> ledger.place(changedQuantity, now));
        verify(db,times(1)).insert(any(Order.class));
        assertEquals(9630, saved.total());
    }
    @Test void rejectedRoundRetainsHistoryButRemovesItsShareAndTax() {
        var first = ledger.place(order(), now);
        when(db.findById("k", Order.class)).thenReturn(first);
        when(db.save(any(Order.class))).thenAnswer(i -> i.getArgument(0));
        ledger.place(new Create("next", "s", "07", venue, guests, List.of(dish(2, true)), 2L), now);
        assertEquals(28890, saved.total());
        assertThrows(IllegalArgumentException.class,
            () -> ledger.advance("k", new Change(Status.REJECTED, " "), now));
        ledger.advance("k", new Change(Status.REJECTED, "Sold out"), now);
        assertEquals(2, saved.orders().size());
        assertEquals(Status.REJECTED, saved.orders().getFirst().status());
        assertEquals("Sold out", saved.orders().getFirst().events().getLast().reason());
        assertEquals(19260, saved.total());
        assertEquals(900, saved.tax());
        assertEquals(List.of(6420L, 6420L, 6420L), saved.shares().stream().map(Share::amount).toList());
    }

    @Test void stateMachineRejectsSkippingAndLateCancellation() {
        assertTrue(Ledger.valid(Status.PLACED,Status.REJECTED));
        assertTrue(Ledger.valid(Status.READY,Status.SERVED));
        assertFalse(Ledger.valid(Status.ACCEPTED,Status.CANCELLED));
        assertFalse(Ledger.valid(Status.PLACED,Status.SERVED));
        assertFalse(Ledger.valid(Status.SERVED,Status.SERVED));
    }
    @Test void paymentRequiresServiceAndIsIdempotent() {
        var created=ledger.place(order(),now);
        Charge charge=new Charge("p","a",9630,Method.CARD,Result.SUCCESS);
        assertThrows(IllegalStateException.class,()->ledger.charge("s",charge,now));
        when(db.findById("k",Order.class)).thenReturn(created);
        when(db.save(any(Order.class))).thenAnswer(i -> i.getArgument(0));
        for (var state:List.of(Status.ACCEPTED,Status.PREPARING,Status.READY,Status.SERVED)) {
            var next=ledger.advance("k",new Change(state,null),now);
            when(db.findById("k",Order.class)).thenReturn(next);
        }
        assertEquals(Status.SERVED,ledger.place(order(),now).status());
        ledger.charge("s",new Charge("f","a",100,Method.UPI,Result.FAILED),now);
        assertEquals(0,saved.paid());
        var p=ledger.charge("s",charge,now);
        when(db.findById("p",Payment.class)).thenReturn(p);
        assertSame(p,ledger.charge("s",charge,now));
        var changedCharge = new Charge("p","a",500,Method.CARD,Result.SUCCESS);
        assertThrows(IllegalStateException.class, () -> ledger.charge("s",changedCharge,now));
        assertEquals(9630,saved.paid());
        assertThrows(IllegalStateException.class,()->ledger.charge("s",new Charge("x","a",1,Method.CASH,Result.SUCCESS),now));
    }
    @Test void revenueExcludesFailedTransactions() {
        when(db.find(any(Query.class),eq(Order.class))).thenReturn(List.of());
        when(db.find(any(Query.class),eq(Payment.class))).thenReturn(List.of(
            new Payment("p","demo","s","a",2500,Method.UPI,Result.SUCCESS,now),
            new Payment("q","demo","s","b",9999,Method.UPI,Result.FAILED,now)));
        var data=new Reports(db,"demo").analytics(now.minusSeconds(10),now.plusSeconds(10),ZoneId.of("Asia/Kolkata"));
        assertEquals(2500L,data.get("revenue"));
    }
}
