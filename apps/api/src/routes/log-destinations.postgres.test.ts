import { logDestinationsSuite } from "./log-destinations.suite";

// Skipped unless TEST_DATABASE_URL is set (see shared/testing).
logDestinationsSuite("postgres");
