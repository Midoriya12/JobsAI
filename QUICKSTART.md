# 🚀 Quick Start Guide

Get JobsAI up and running in 5 minutes!

## Prerequisites

- Node.js 18+ installed
- npm or yarn package manager
- Git

## Step 1: Setup Backend (5 minutes)

```bash
# Navigate to backend
cd backend

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# Or create .env manually with the credentials provided

# The .env file should have:
# - DATABASE_URL (Supabase connection string)
# - REDIS_URL (Upstash Redis)
# - S3_* variables (AWS S3 credentials)
# - OPENAI_API_KEY
# - JWT_SECRET

# Generate Prisma client
npx prisma generate

# Push database schema (if not already done)
# npx prisma db push

# Start the backend server
npm run start:dev
```

Backend will be running at `http://localhost:3001`

## Step 2: Setup Web Frontend (2 minutes)

Open a new terminal:

```bash
# Navigate to web directory
cd web

# Install dependencies
npm install

# Create environment file
echo "NEXT_PUBLIC_API_URL=http://localhost:3001" > .env.local

# Start the development server
npm run dev
```

Web app will be available at `http://localhost:3000`

## Step 3: Test the Application

1. Open `http://localhost:3000` in your browser
2. Click "Get Started" to create an account
3. Fill in your details and sign up
4. Upload a resume (PDF or DOCX) in your profile
5. Go to the Jobs page and start swiping!

## Database Already Set Up?

If the Supabase database tables are already created, you can skip the `npx prisma db push` step. The backend will connect to the existing tables.

## Seeding Sample Jobs

To add sample jobs for testing:

```bash
# Make a POST request to the seed endpoint
curl -X POST http://localhost:3001/scraper/seed
```

Or use a tool like Postman/Insomnia to POST to `http://localhost:3001/scraper/seed`

## Troubleshooting

### Backend won't start
- Check that all environment variables are set in `.env`
- Verify DATABASE_URL is correct
- Run `npm install` again

### Web app shows connection error
- Ensure backend is running on port 3001
- Check that `.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:3001`
- Clear browser cache and reload

### Can't log in
- Make sure the backend is running
- Check browser console for errors
- Verify JWT_SECRET is set in backend `.env`

### No jobs showing up
- Seed the database with sample jobs using the scraper endpoint
- Check backend logs for errors
- Verify database connection

## Next Steps

- Explore the codebase
- Read the full [README.md](./README.md) for detailed documentation
- Customize the job scraping sources in `backend/src/job/scraper.service.ts`
- Deploy to production following the deployment guide in README

## Need Help?

- Check the [README.md](./README.md) for comprehensive documentation
- Review backend logs: Backend terminal will show API requests and errors
- Check browser console: Web app errors will appear in DevTools

---

**Ready to swipe? Happy job hunting! 🎯**
