-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create User table
CREATE TABLE IF NOT EXISTS "User" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT,
    "resumeUrl" TEXT,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Job table
CREATE TABLE IF NOT EXISTS "Job" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT NOT NULL,
    url TEXT NOT NULL,
    source TEXT NOT NULL,
    "externalId" TEXT,
    embedding vector(1536),
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source, "externalId")
);

-- Create indexes for Job table
CREATE INDEX IF NOT EXISTS idx_job_location ON "Job"(location);
CREATE INDEX IF NOT EXISTS idx_job_title ON "Job"(title);

-- Create Application Status enum
DO $$ BEGIN
    CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'SUBMITTED', 'FAILED', 'INTERVIEW', 'OFFER', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create Application table
CREATE TABLE IF NOT EXISTS "Application" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    status "ApplicationStatus" DEFAULT 'PENDING',
    "userId" TEXT NOT NULL REFERENCES "User"(id),
    "jobId" TEXT NOT NULL REFERENCES "Job"(id),
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Swipe Direction enum
DO $$ BEGIN
    CREATE TYPE "SwipeDirection" AS ENUM ('RIGHT', 'LEFT');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create UserJobSwipe table
CREATE TABLE IF NOT EXISTS "UserJobSwipe" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "userId" TEXT NOT NULL REFERENCES "User"(id),
    "jobId" TEXT NOT NULL REFERENCES "Job"(id),
    direction "SwipeDirection" NOT NULL,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE("userId", "jobId")
);
