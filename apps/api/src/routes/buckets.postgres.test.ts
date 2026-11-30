import { bucketsSuite } from "./buckets.suite";

// Skipped unless TEST_DATABASE_URL is set (see shared/testing).
bucketsSuite("postgres");
