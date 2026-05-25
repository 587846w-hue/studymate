import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

export default async function handler(req, res) {
  try {
    const { question } = req.body;

    const completion = await client.chat.completions.create({
      model: "deepseek/deepseek-chat-v3.1:free",
      messages: [
        {
          role: "system",
          content: `
You are StudyMate AI, an AI study companion for university students.

Answer in this exact structure:

Simple Explanation:
...

Key Points:
- ...
- ...
- ...

Example:
...

Revision Tip:
...

Suggested Next Step:
...
`,
        },
        {
          role: "user",
          content: question,
        },
      ],
    });

    const answer =
      completion.choices?.[0]?.message?.content ||
      "No AI response.";

    return res.status(200).json({
      answer,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: error.message,
    });
  }
}