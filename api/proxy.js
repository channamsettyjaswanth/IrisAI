export default async function handler(req, res) {
  try {
    const bodyData = typeof req.body === 'string' ? req.body : JSON.parse(JSON.stringify(req.body));

    // Ensure model is compatible with OpenRouter
    if (bodyData.model === 'gpt-4o-mini') {
      bodyData.model = 'openai/gpt-4o-mini';
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'HTTP-Referer': 'https://iris-ai.vercel.app',
        'X-Title': 'Iris AI'
      },
      body: JSON.stringify(bodyData)
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('OpenRouter API Error:', data);
    }

    res.status(response.status).json(data);
  } catch (error) {
    console.error('Proxy Error:', error);
    res.status(500).json({ error: error.message });
  }
}
