package com.dinesync;

import static com.dinesync.model.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import com.dinesync.service.Ledger;
import com.dinesync.service.Pricing;
import com.mongodb.client.MongoClients;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.utility.DockerImageName;

class ReplicaTest {
    @Test void orderAndBillCommitOrRollBackTogether() {
        String uri = System.getenv("DINESYNC_TEST_MONGO_URI");
        if (uri != null) {
            verifyLedger(uri);
            return;
        }
        // Standalone Maven runs can use Docker without installing the Node dependencies.
        assumeTrue(DockerClientFactory.instance().isDockerAvailable(), "Run npm test or start Docker");
        try (var mongo = new MongoDBContainer(DockerImageName.parse("mongo:7.0.24"))) {
            mongo.start();
            verifyLedger(mongo.getReplicaSetUrl());
        }
    }

    private void verifyLedger(String uri) {
        try (var client = MongoClients.create(uri)) {
            var factory = new SimpleMongoClientDatabaseFactory(client, "test_" + UUID.randomUUID());
            var db = new MongoTemplate(factory);
            var ledger = new Ledger(db, new Application().transactions(factory), new Pricing(), "demo");
            var venue = new Venue("Cafe", "Hyderabad", 500, 0, "Asia/Kolkata");
            var guest = new Guest("a", "Ana");
            var item = new Item("i", "a", "Pasta", "Mains", 10000, 0, 1, 12,
                                List.of(), List.of(), "", false, true);
            var now = Instant.now();
            var first = new Create("one", "s", "07", venue, List.of(guest), List.of(item), 1L);
            ledger.place(first, now);
            ledger.advance("one", new Change(Status.ACCEPTED, null), now);
            assertEquals(Status.ACCEPTED, ledger.place(first, now).status());
            assertEquals(10500, ledger.bill("s").total());

            // Duplicate diners fail during bill allocation, after the order insert.
            var invalid = new Create("two", "s", "07", venue, List.of(guest, guest), List.of(item), 2L);
            assertThrows(IllegalArgumentException.class, () -> ledger.place(invalid, now));
            assertNull(db.findById("two", Order.class));
            assertEquals(1, ledger.bill("s").orders().size());
            assertEquals(10500, ledger.bill("s").total());
        }
    }
}
