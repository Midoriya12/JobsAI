# Supabase Database Setup

This guide will help you set up the JobsAI database on Supabase.

## Option 1: Using Prisma (Recommended)

1. **Get Your Supabase Connection String**
   - Go to your Supabase project dashboard
   - Navigate to Settings > Database
   - Copy the "Connection string" under "Connection pooling"
   - It should look like: `postgresql://postgres.[PROJECT_REF]:[YOUR_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`

2. **Update Backend .env**
   ```env
   DATABASE_URL="your_connection_string_here"
   ```

3. **Push the Schema**
   ```bash
   cd backend
   npx prisma db push
   ```

4. **Verify Tables Created**
   - Go to Supabase dashboard > Table Editor
   - You should see: User, Job, Application, UserJobSwipe tables

## Option 2: Manual SQL Setup

If Prisma doesn't work, you can create tables manually:

1. **Go to SQL Editor in Supabase**
   - Navigate to SQL Editor in your Supabase dashboard

2. **Copy and Run the SQL from backend/schema.sql**

```sql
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

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_job_location ON "Job"(location);
CREATE INDEX IF NOT EXISTS idx_job_title ON "Job"(title);

-- Create enums
DO $$ BEGIN
    CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'SUBMITTED', 'FAILED', 'INTERVIEW', 'OFFER', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "SwipeDirection" AS ENUM ('RIGHT', 'LEFT');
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

-- Create UserJobSwipe table
CREATE TABLE IF NOT EXISTS "UserJobSwipe" (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "userId" TEXT NOT NULL REFERENCES "User"(id),
    "jobId" TEXT NOT NULL REFERENCES "Job"(id),
    direction "SwipeDirection" NOT NULL,
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE("userId", "jobId")
);
```

3. **Run the Query**
   - Click "Run" in the SQL Editor
   - Check for any errors
   - Verify tables were created in Table Editor

## Insert Sample Data (Optional)

To test the application, you can insert some sample jobs:

```sql
INSERT INTO "Job" (title, company, location, description, url, source) VALUES
('Senior Software Engineer', 'TechCorp', 'San Francisco, CA', 'We are looking for a senior software engineer...', 'https://techcorp.com/jobs/123', 'manual'),
('Full Stack Developer', 'StartupXYZ', 'New York, NY', 'Join our team as a full stack developer...', 'https://startupxyz.com/careers/456', 'manual'),
('Backend Engineer', 'DataCo', 'Remote', 'Build scalable backend systems...', 'https://dataco.com/jobs/789', 'manual');
```

## Common Issues

### Issue: "Extension vector does not exist"

**Solution**: pgvector extension might not be enabled. Enable it in Supabase:
- Go to Database > Extensions
- Search for "vector"
- Click "Enable" next to pgvector

### Issue: Permission denied

**Solution**: You might need to use the direct connection (not pooler) for migrations:

```env
# Use this for migrations only
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres"
```

Then switch back to pooler URL for the application.

### Issue: Prisma can't connect

**Solution**: Check these:
1. Password is URL-encoded (@ becomes %40)
2. Project reference is correct
3. Database is not paused (free tier pauses after inactivity)
4. Network allows connections to Supabase

## Verify Setup

After setup, verify everything works:

```bash
cd backend
npx prisma studio
```

This will open Prisma Studio where you can view/edit your database tables.

## Database Maintenance

### Backup
Supabase automatically backs up your database. You can also create manual backups:
- Go to Database > Backups in Supabase dashboard

### Reset Database
To start fresh:

```sql
DROP TABLE IF EXISTS "UserJobSwipe" CASCADE;
DROP TABLE IF EXISTS "Application" CASCADE;
DROP TABLE IF EXISTS "Job" CASCADE;
DROP TABLE IF EXISTS "User" CASCADE;
DROP TYPE IF EXISTS "ApplicationStatus";
DROP TYPE IF EXISTS "SwipeDirection";
```

Then rerun the setup SQL.

---

**Need more help? Check the main [README.md](./README.md) or [QUICKSTART.md](./QUICKSTART.md)**
