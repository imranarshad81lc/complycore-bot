import fs from "fs";
import OpenAI from "openai";

const openai = new OpenAI();

export async function STT(path) {
  const transcription = await openai.audio.transcriptions.create({
    file: fs.createReadStream("path"),
    model: "whisper-1",
  });

  return transcription.text;
}
