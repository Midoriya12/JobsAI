const axios = require('axios');

async function testJobsAPI() {
  try {
    // Step 1: Login to get token
    console.log('Step 1: Logging in...');
    const loginResponse = await axios.post('http://localhost:3001/auth/login', {
      email: 'Charanjit',
      password: 'Charanjit'
    });

    const token = loginResponse.data.access_token;
    console.log('✓ Login successful, got token');

    // Step 2: Get user profile
    console.log('\nStep 2: Getting user profile...');
    const profileResponse = await axios.get('http://localhost:3001/user/profile', {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log('✓ Profile:', profileResponse.data.email, '- onboardingComplete:', profileResponse.data.onboardingComplete);

    // Step 3: Get jobs
    console.log('\nStep 3: Getting jobs...');
    const startTime = Date.now();
    const jobsResponse = await axios.get('http://localhost:3001/jobs?limit=20', {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000 // 10 second timeout
    });
    const duration = Date.now() - startTime;

    console.log(`✓ Got ${jobsResponse.data.length} jobs in ${duration}ms`);
    if (jobsResponse.data.length > 0) {
      console.log('First job:', jobsResponse.data[0].title, 'at', jobsResponse.data[0].company);
    }

  } catch (error) {
    console.error('\n✗ ERROR:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
    if (error.code === 'ECONNABORTED') {
      console.error('REQUEST TIMED OUT - API is hanging!');
    }
  }
}

testJobsAPI();
