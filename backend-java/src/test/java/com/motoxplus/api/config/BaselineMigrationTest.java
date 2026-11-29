package com.motoxplus.api.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;

/**
 * Proves the database takeover is safe to rehearse:
 *  - baseline V1 (the 17 concatenated Prisma migrations) builds exactly the tables/columns/types that
 *    Prisma's own generated schema describes, plus the hand-written CHECK constraints that generated schema lacks;
 *  - the whole chain (V1 -> V2) applies to an empty database;
 *  - BaselineGuard refuses to adopt a database Prisma has not fully migrated.
 */
class BaselineMigrationTest {
    static EmbeddedPostgres pg;
    static int dbCounter = 0;

    @BeforeAll
    static void start() throws Exception {
        pg = EmbeddedPostgres.builder().start();
    }

    @AfterAll
    static void stop() throws Exception {
        pg.close();
    }

    private static synchronized DataSource freshDatabase() throws SQLException {
        String name = "t" + (++dbCounter);
        try (Connection c = pg.getPostgresDatabase().getConnection(); Statement s = c.createStatement()) {
            s.execute("CREATE DATABASE " + name);
        }
        try {
            return pg.getDatabase("postgres", name);
        } catch (Exception e) {
            throw new SQLException(e);
        }
    }

    private static Flyway flyway(DataSource ds, String target) {
        return Flyway.configure().dataSource(ds)
                .schemas("public").defaultSchema("public").createSchemas(false)
                .locations("classpath:db/migration").target(target).cleanDisabled(true).load();
    }

    private static List<String> columns(DataSource ds) {
        return new JdbcTemplate(ds).queryForList("""
                SELECT table_name || '.' || column_name || ' ' || udt_name || ' null=' || is_nullable
                  FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name NOT IN ('flyway_schema_history', '_prisma_migrations')
                 ORDER BY 1""", String.class);
    }

    @Test
    void baselineBuildsTheSameTablesAndColumnsAsPrismasGeneratedSchema() throws Exception {
        DataSource fromBaseline = freshDatabase();
        flyway(fromBaseline, "1").migrate();

        DataSource fromPrisma = freshDatabase();
        try (Connection c = fromPrisma.getConnection()) {
            ScriptUtils.executeSqlScript(c, new ClassPathResource("prisma-schema.sql"));
        }

        List<String> a = columns(fromBaseline);
        List<String> b = columns(fromPrisma);
        assertThat(a).isNotEmpty();
        TreeSet<String> onlyBaseline = new TreeSet<>(a);
        onlyBaseline.removeAll(b);
        TreeSet<String> onlyPrisma = new TreeSet<>(b);
        onlyPrisma.removeAll(a);
        assertThat(onlyBaseline).as("columns only in baseline V1 (test resource prisma-schema.sql may be stale?)").isEmpty();
        assertThat(onlyPrisma).as("columns only in Prisma's generated schema (baseline V1 is missing them)").isEmpty();
    }

    @Test
    void baselineKeepsTheHandWrittenCheckConstraintsPrismaCannotGenerate() throws Exception {
        DataSource ds = freshDatabase();
        flyway(ds, "1").migrate();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        // "exactly one owner" (dealer XOR customer) checks on Order / Cart / Invoice / PaymentSubmission.
        List<String> checks = jdbc.queryForList("""
                SELECT conrelid::regclass::text FROM pg_constraint
                 WHERE contype = 'c' AND connamespace = 'public'::regnamespace
                   AND pg_get_constraintdef(oid) ILIKE '%customerId%' AND pg_get_constraintdef(oid) ILIKE '%dealerId%'""", String.class);
        assertThat(checks).as("dealer/customer exclusivity CHECKs").isNotEmpty();
    }

    @Test
    void wholeChainAppliesToAnEmptyDatabase() throws Exception {
        DataSource ds = freshDatabase();
        var result = flyway(ds, "latest").migrate();
        assertThat(result.success).isTrue();
        assertThat(result.migrationsExecuted).isEqualTo(8); // V1 baseline script + V2 marketplace + V3 vendor onboarding + V4 listings + V5 customer type/GSTIN + V6 Delhivery warehouses + V7 order idempotency key + V8 vehicle segments
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM public.\"Order\"", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM marketplace.permission", Integer.class)).isEqualTo(23); // 22 from V2 + vendor.warehouse.manage (V6)
    }

    /** V8 splits the old category list into segment + powertrain and carries existing rows across. */
    @Test
    void vehicleSegmentsMigrationMapsTheOldCategoriesAndVendorSegments() throws Exception {
        DataSource ds = freshDatabase();
        flyway(ds, "7").migrate();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.update("INSERT INTO \"VehicleManufacturer\" (id, name, slug, \"updatedAt\") VALUES ('m', 'Make', 'make', now())");
        String vehicle = "INSERT INTO \"Vehicle\" (id, name, slug, category, \"manufacturerId\", \"updatedAt\") VALUES (?, ?, ?, ?::\"VehicleCategory\", 'm', now())";
        jdbc.update(vehicle, "bike", "Bike", "bike", "MOTORCYCLE");
        jdbc.update(vehicle, "ev", "EV", "ev", "ELECTRIC");
        jdbc.update(vehicle, "cv", "Loader", "loader", "COMMERCIAL");
        String type = "INSERT INTO \"VehicleType\" (id, category, \"updatedAt\") VALUES (?, ?::\"VehicleCategory\", now())";
        jdbc.update(type, "t-scooter", "SCOOTER");
        jdbc.update(type, "t-ev", "ELECTRIC");
        jdbc.update(type, "t-cv", "COMMERCIAL");
        String vendor = "INSERT INTO \"Vendor\" (id, \"vendorCode\", \"companyName\", \"ownerName\", email, phone, city, state, \"updatedAt\", \"vehicleSegments\") "
                + "VALUES (?, ?, 'Co', 'Owner', ?, '9999999999', 'Pune', 'MH', now(), ?::\"VehicleSegment\"[])";
        jdbc.update(vendor, "v1", "V1", "v1@e.test", "{SCOOTER,THREE_WHEELER,COMMERCIAL_VEHICLE}");
        jdbc.update(vendor, "v2", "V2", "v2@e.test", "{}");

        var result = flyway(ds, "latest").migrate();

        assertThat(result.success).isTrue();
        assertThat(jdbc.queryForList("SELECT id || ' ' || category || ' ' || powertrain FROM \"Vehicle\" ORDER BY id", String.class))
                .containsExactly("bike MOTORCYCLE PETROL", "cv THREE_WHEELER_CARGO PETROL", "ev SCOOTER ELECTRIC");
        assertThat(jdbc.queryForList("SELECT id || ' ' || category FROM \"VehicleType\" ORDER BY id", String.class))
                .containsExactly("t-cv THREE_WHEELER_CARGO", "t-scooter SCOOTER");
        assertThat(jdbc.queryForObject("SELECT \"vehicleSegments\"::text FROM \"Vendor\" WHERE id = 'v1'", String.class))
                .isEqualTo("{SCOOTER,THREE_WHEELER_PASSENGER,THREE_WHEELER_CARGO,SMALL_COMMERCIAL,LIGHT_TRUCK,HEAVY_TRUCK,BUS}");
        assertThat(jdbc.queryForObject("SELECT \"vehicleSegments\"::text FROM \"Vendor\" WHERE id = 'v2'", String.class)).isEqualTo("{}");
        assertThat(jdbc.queryForList("SELECT unnest(enum_range(NULL::\"VehicleCategory\"))::text", String.class))
                .containsExactly("MOTORCYCLE", "SCOOTER", "THREE_WHEELER_PASSENGER", "THREE_WHEELER_CARGO",
                        "SMALL_COMMERCIAL", "LIGHT_TRUCK", "HEAVY_TRUCK", "BUS");
        // Default still works for new vendors, and the throwaway helper is gone.
        jdbc.update("INSERT INTO \"Vendor\" (id, \"vendorCode\", \"companyName\", \"ownerName\", email, phone, city, state, \"updatedAt\") "
                + "VALUES ('v3', 'V3', 'Co', 'Owner', 'v3@e.test', '9999999999', 'Pune', 'MH', now())");
        assertThat(jdbc.queryForObject("SELECT \"vehicleSegments\"::text FROM \"Vendor\" WHERE id = 'v3'", String.class)).isEqualTo("{}");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_proc WHERE proname = 'mx_v8_vehicle_segments'", Integer.class)).isZero();
    }

    // ---- BaselineGuard ----------------------------------------------------------------------------

    @Test
    void guardRefusesADatabaseWithoutPrismasMigrationTable() throws Exception {
        DataSource ds = freshDatabase();
        flyway(ds, "1").migrate(); // has tables, but no _prisma_migrations
        try (Connection c = ds.getConnection()) {
            assertThatThrownBy(() -> BaselineGuard.verify(c, BaselineGuard.expectedMigrations()))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("no Prisma migration table");
        }
    }

    @Test
    void guardNamesTheMigrationsPrismaHasNotApplied() throws Exception {
        DataSource ds = freshDatabase();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        createPrismaTable(jdbc);
        List<String> expected = BaselineGuard.expectedMigrations();
        assertThat(expected).hasSize(17);
        // Everything applied except the last, plus one rolled back and one unfinished.
        for (String m : expected.subList(0, expected.size() - 1)) insertApplied(jdbc, m);
        List<String> missing = new ArrayList<>(List.of(expected.get(expected.size() - 1)));
        try (Connection c = ds.getConnection()) {
            assertThatThrownBy(() -> BaselineGuard.verify(c, expected))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining(missing.get(0));
        }
        jdbc.update("UPDATE _prisma_migrations SET rolled_back_at = now() WHERE migration_name = ?", expected.get(0));
        insertApplied(jdbc, expected.get(expected.size() - 1));
        try (Connection c = ds.getConnection()) {
            assertThatThrownBy(() -> BaselineGuard.verify(c, expected))
                    .as("a rolled-back migration does not count as applied")
                    .hasMessageContaining(expected.get(0));
        }
    }

    @Test
    void guardPassesWhenPrismaAppliedEverything() throws Exception {
        DataSource ds = freshDatabase();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        createPrismaTable(jdbc);
        List<String> expected = BaselineGuard.expectedMigrations();
        for (String m : expected) insertApplied(jdbc, m);
        try (Connection c = ds.getConnection()) {
            BaselineGuard.verify(c, expected); // no exception
        }
    }

    @Test
    void baselineOnAnExistingPrismaDatabaseIsRecordedNotExecuted() throws Exception {
        DataSource ds = freshDatabase();
        // Simulate production: schema built by Prisma, its migration table fully populated, no Flyway history.
        try (Connection c = ds.getConnection()) {
            ScriptUtils.executeSqlScript(c, new ClassPathResource("prisma-schema.sql"));
        }
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        createPrismaTable(jdbc);
        for (String m : BaselineGuard.expectedMigrations()) insertApplied(jdbc, m);
        jdbc.update("INSERT INTO \"User\" (id, name, email, password, \"updatedAt\") VALUES ('keep', 'Keep Me', 'k@e.test', 'x', now())");

        var result = Flyway.configure().dataSource(ds)
                .schemas("public").defaultSchema("public").createSchemas(false)
                .locations("classpath:db/migration").baselineOnMigrate(true).baselineVersion("1")
                .callbacks(new BaselineGuard()).cleanDisabled(true).load().migrate();

        assertThat(result.success).isTrue();
        assertThat(result.migrationsExecuted).as("only V2..V8 run; V1 is adopted, not executed").isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT name FROM \"User\" WHERE id = 'keep'", String.class)).isEqualTo("Keep Me");
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM public.flyway_schema_history WHERE type = 'BASELINE' AND version = '1'", Integer.class)).isEqualTo(1);
    }

    /**
     * Production's real starting point: every migration in prisma/migrations applied by Prisma, including the ones
     * written after the baseline (20261112000000_sync_schema created V5/V6's columns, enums and table; the next one
     * added Order.idempotencyKey). Flyway must adopt V1 and converge V2..V7 onto that without failing.
     */
    @Test
    void migratesTheLiveDatabaseWhosePrismaHistoryRanPastTheBaseline() throws Exception {
        java.nio.file.Path dir = java.nio.file.Paths.get("..", "prisma", "migrations");
        org.junit.jupiter.api.Assumptions.assumeTrue(java.nio.file.Files.isDirectory(dir), "prisma/migrations not checked out");
        List<java.nio.file.Path> migrations;
        try (var s = java.nio.file.Files.list(dir)) {
            migrations = s.filter(java.nio.file.Files::isDirectory).sorted().toList();
        }
        assertThat(migrations.stream().map(p -> p.getFileName().toString()))
                .as("the Prisma history this test replays").contains("20261112000000_sync_schema", "20261112100000_order_idempotency_key");

        DataSource ds = freshDatabase();
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        createPrismaTable(jdbc);
        try (Connection c = ds.getConnection()) {
            for (java.nio.file.Path m : migrations) {
                // Whole file in one call, as Prisma sends it (DO blocks with custom dollar quotes can't be split on ';').
                try (Statement st = c.createStatement()) {
                    st.execute(java.nio.file.Files.readString(m.resolve("migration.sql")));
                }
                insertApplied(jdbc, m.getFileName().toString());
            }
        }
        jdbc.update("INSERT INTO \"User\" (id, name, email, password, role, \"updatedAt\") VALUES ('d1', 'Dealer', 'd@e.test', 'x', 'DEALER', now())");

        var result = Flyway.configure().dataSource(ds)
                .schemas("public").defaultSchema("public").createSchemas(false)
                .locations("classpath:db/migration").baselineOnMigrate(true).baselineVersion("1")
                .callbacks(new BaselineGuard()).cleanDisabled(true).load().migrate();

        assertThat(result.success).isTrue();
        // What Prisma could not create is now there.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_trigger WHERE tgname = 'User_customerType_guard'", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT \"customerType\"::text FROM \"User\" WHERE id = 'd1'", String.class)).isEqualTo("B2B");
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM pg_constraint WHERE conrelid = 'public."DelhiveryWarehouse"'::regclass AND contype = 'c'""",
                Integer.class)).isEqualTo(16);
        assertThat(jdbc.queryForObject("SELECT to_regclass('public.\"DelhiveryWarehouse_one_motoxplus_idx\"') IS NOT NULL", Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM marketplace.permission", Integer.class)).isGreaterThan(0);
        // Same tables and columns as a database built by Flyway alone.
        DataSource flywayOnly = freshDatabase();
        flyway(flywayOnly, "latest").migrate();
        assertThat(columns(ds)).isEqualTo(columns(flywayOnly));
    }

    private static void createPrismaTable(JdbcTemplate jdbc) {
        jdbc.execute("""
                CREATE TABLE public._prisma_migrations (
                    id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL, finished_at timestamptz,
                    migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz,
                    started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0)""");
    }

    private static void insertApplied(JdbcTemplate jdbc, String name) {
        jdbc.update("INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count) "
                + "VALUES (?, 'x', now(), ?, 1)", java.util.UUID.randomUUID().toString(), name);
    }
}
