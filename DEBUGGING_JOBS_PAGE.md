# Debugging: /jobs Page Not Loading

## Problem
The /jobs page shows a blank white screen and keeps loading indefinitely.

## Root Cause
The page is likely stuck in one of these states:
1. **Onboarding not complete** - User is being redirected to /onboarding but onboarding page has issues
2. **Auth loading stuck** - AuthContext is stuck in loading state
3. **API call failing** - GET /jobs API is timing out or failing

## Quick Fix - Try This First

### Option 1: Check Onboarding Status

1. Open Prisma Studio: http://localhost:5556
2. Go to "User" table
3. Find your user record
4. Check the `onboardingComplete` field
5. If it's `false` or `null`, set it to `true`
6. Refresh the /jobs page

### Option 2: Check Browser Console

1. Open browser console (F12)
2. Look for errors
3. Check Network tab for failed requests
4. Share any error messages

### Option 3: Bypass Onboarding Check (Temporary)

Open `web/app/jobs/page.tsx` and comment out the onboarding redirect:

```typescript
useEffect(() => {
  if (!loading && !user) {
    router.push('/auth/login');
  }
  // TEMPORARILY COMMENTED OUT - for debugging
  // else if (user && user.onboardingComplete === false) {
  //   router.push('/onboarding');
  // }
}, [user, loading, router]);
```

## Permanent Fix

I'll implement a proper fix that handles all edge cases.
