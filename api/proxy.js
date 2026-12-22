export default async function handler(req, res) {
  try {
    const bodyData = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: bodyData
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('OpenAI API Error:', data);
    }

    res.status(response.status).json(data);
  } catch (error) {
    console.error('Proxy Error:', error);
    res.status(500).json({ error: error.message });
  }
}