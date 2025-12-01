const axios = require('axios');

async function getToken() {
  try {
    // Use an existing test user
    const response = await axios.post('http://localhost:3001/auth/login', {
      email: 'testuser@example.com',
      password: 'password123'
    });

    console.log('Token:', response.data.access_token);
    return response.data.access_token;
  } catch (error) {
    // If that doesn't work, try another user
    try {
      const response2 = await axios.post('http://localhost:3001/auth/login', {
        email: 'test@example.com',
        password: 'password123'
      });
      console.log('Token:', response2.data.access_token);
      return response2.data.access_token;
    } catch (error2) {
      console.error('Login failed:',error2.response?.data || error2.message);
      console.log('\nPlease provide your actual login credentials.');
      console.log('Email: Bille.sai12@gmail.com');
      console.log('What is your password?');
    }
  }
}

getToken();
