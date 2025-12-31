import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import { OpenAIEmbeddings } from "@langchain/openai";
import OpenAI from "openai";
import { ConversationalRetrievalQAChain } from "langchain/chains";
import fs from "fs";
import { HNSWLib } from "@langchain/community/vectorstores/hnswlib";
import { PromptTemplate } from "@langchain/core/prompts";
import { PDFExtract } from "pdf.js-extract";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import EventEmitter from "eventemitter3";

const app = express();
app.use(cors());
app.use(bodyParser.urlencoded({ extended: true }));

const emitter = new EventEmitter();

const pdfExtract = new PDFExtract();

const options = {};

import sqlite3 from "sqlite3";

const db = new sqlite3.Database("vector_data.sqlite");
import path from "path";

export function createRecord(name, source, vectorpath, prompt, stat) {
  const sql = `INSERT INTO records (Name, Source, Path, Prompt, Status, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`;
  db.run(
    sql,
    [name, source, vectorpath, prompt, stat, Date.now(), Date.now()],
    function (err) {
      if (err) {
        return console.error(err.message);
      }
      return `A row has been inserted with rowid ${this.lastID}`;
    }
  );
}

// Get a single record by ID
export function getRecord() {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM records WHERE Status = TRUE LIMIT 1`;

    db.get(sql, (err, row) => {
      if (err) {
        reject(err.message); // Reject the Promise if there's an error
      } else {
        resolve(row); // Resolve the Promise with the retrieved row
      }
    });
  });
}

// Get all records
export async function getAllRecords() {
  const sql = `SELECT * FROM records`;
  return new Promise((resolve, reject) => {
    db.all(sql, [], (err, rows) => {
      if (err) {
        reject(err.message);
      } else {
        resolve(rows);
      }
    });
  });
}

export async function updateRecord(id, prompt) {
  return new Promise((resolve, reject) => {
    const sql = `UPDATE records SET Prompt = ?, updatedAt = ? WHERE id = ?`;
    db.run(sql, [prompt, Date.now(), id], function (err) {
      if (err) {
        reject(err.message); // Rejects the Promise if there's an error
      } else {
        resolve(`updated successfully`); // Resolves the Promise with the success message
      }
    });
  });
}

export async function defaultRecord(id) {
  // Parameterized query for updating others
  db.run(
    `UPDATE records SET Status = 0 WHERE id != ?`,
    [id],
    async function (err) {
      if (err) {
        console.error(err.message);
      }
      db.run(
        `UPDATE records SET Status =1 WHERE id = ?`,
        [id],
        async function (err) {
          if (err) {
            console.error(err.message);
          }
        }
      );
    }
  );
  return "done";
}

export async function deleteRecord(id, path) {
  try {
    await deleteFolderRecursive(path);

    const sql = `DELETE FROM records WHERE id = ?`;
    return new Promise((resolve, reject) => {
      db.run(sql, id, function (err) {
        if (err) {
          reject(err.message);
        } else {
          resolve("Item deleted successfully!");
        }
      });
    });
  } catch (error) {
    console.error(error);
    throw new Error("Failed to delete record and associated data.");
  }
}

async function deleteFolderRecursive(folderPath) {
  const fsPromises = fs.promises;
  try {
    await fsPromises.access(folderPath);
    const entries = await fsPromises.readdir(folderPath);
    for (const entry of entries) {
      const currentPath = path.join(folderPath, entry);
      const entryStat = await fsPromises.lstat(currentPath);
      if (entryStat.isDirectory()) {
        // Recurse into a subdirectory
        await deleteFolderRecursive(currentPath);
      } else {
        // Delete a file
        await fsPromises.unlink(currentPath);
      }
    }
    await fsPromises.rmdir(folderPath);
  } catch (err) {
    // If the directory does not exist, handle the error
    if (err.code !== "ENOENT") {
      throw err;
    }
  }
}

export const chatNow = async (req, res) => {
  const { history, query } = req.body;

  const question = query;

  const model = new OpenAI({});
  const VECTOR_STORE_PATH = `./extracted_text.index`;

  let vectorStore;
  if (fs.existsSync(VECTOR_STORE_PATH)) {
    console.log("Vector Exists..");
    vectorStore = await HNSWLib.load(VECTOR_STORE_PATH, new OpenAIEmbeddings());
  }
  const qa_template = `Use the following pieces of context to answer the question at the end. If you don't know the answer, just say "Sorry I dont know, I am learning from Aliens", don't try to make up an answer.
  {context}  Question: {question}
  Helpful Answer:`;

  const chain = ConversationalRetrievalQAChain.fromLLM(
    model,
    vectorStore.asRetriever({
      search_type: "similarity",
    })
  );

  const resp = await chain.invoke({
    question: question,
    chat_history: history.map((h) => h.content).join("\n"),
  });

  return res.status(200).json({
    role: "assistant",
    content: resp.text,
    links: [""],
  });
};

// const client = new OpenAI({baseURL: "https://api.openai-proxy.com/v1"});
export const createThread = async (debug = false) => {
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
  const thread = await client.beta.threads.create();
  console.log(client.apiKey);
  if (debug) {
    console.log("Thread ID: ", thread.id);
  }
  let thread_id = thread.id;
  return { thread_id, client };
};

// export const getCompletion = async (
//   assistant_id,
//   thread_id,
//   client,
//   res,
//   user_input,
//   debug = false
// ) => {
//   if (debug) {
//     console.log("Getting completion...");
//   }

//   const message = await client.beta.threads.messages.create(thread_id, {
//     role: "user",
//     content: user_input,
//   });
//   const stream = client.beta.threads.runs
//     .createAndStream(thread_id, {
//       assistant_id: assistant_id, // Ensure this variable is correctly defined
//     })
//     .on("textCreated", (text) => {
//       console.log("textCreated event:", text);
//     })
//     .on("textDelta", (textDelta) => {
//       emitter.emit("textDelta", textDelta.value);
//       // console.log("textDelta event:", textDelta.value);
//     });
//   // .on('toolCallCreated', (toolCall) => process.stdout.write(`\nassistant > ${toolCall.type}\n\n`))
//   // .on('toolCallDelta', (toolCallDelta, snapshot) => {
//   //   if (toolCallDelta.type === 'code_interpreter') {
//   //     if (toolCallDelta.code_interpreter.input) {
//   //       process.stdout.write(toolCallDelta.code_interpreter.input);
//   //     }
//   //     if (toolCallDelta.code_interpreter.outputs) {
//   //       process.stdout.write("\noutput >\n");
//   //       toolCallDelta.code_interpreter.outputs.forEach(output => {
//   //         if (output.type === "logs") {
//   //           process.stdout.write(`\n${output.logs}\n`);
//   //         }
//   //       });
//   //     }
//   //   }
//   // });

//   //     let run = await client.beta.threads.runs.create(thread_id, {
//   //     assistant_id: assistant_id,
//   //   });

//   //   while (true) {
//   //     while (run.status === "queued" || run.status === "in_progress") {
//   //       run = await client.beta.threads.runs.retrieve(thread_id, run.id);
//   //       await new Promise((resolve) => setTimeout(resolve, 1000));
//   //     }

//   //     const messages = await client.beta.threads.messages.list(thread_id);
//   //     let message = messages.data[0].content[0].text.value;
//   //     if (debug) {
//   //       console.log(message);
//   //     }
//   //     return message;
//   //   }
// };

// // const threadId = await createThread();
// // console.log(threadId);

// export const streamUserRequest = async (req, res) => {
//   // Setup SSE for streaming response in Node.js

//   res.writeHead(200, {
//     "Content-Type": "text/event-stream",
//     "Cache-Control": "no-cache, no-transform",
//     Connection: "keep-alive",
//   });

//   // listen for "textDelta" event and Send partial text to the client
//   emitter.on("textDelta", (data) => {
//     const responseObject = { role: "assistant", content: data };
//     const formattedData = `${JSON.stringify(responseObject)}\n\n`;
//     console.log("res event" + formattedData);
//     res.write(formattedData);

//     // res.write(`role: assistant\n${formattedData}`);
//     // res.write(JSON.stringify(
//     //   {
//     //     role: "assistant",
//     //     content: data,
//     //    }
//     // ));
//   });
//   req.on("close", () => {
//     console.log("Client disconnected");
//     emitter.removeAllListeners(); // Clean up event listeners on disconnect
//   });

//   res.status(200).json({ role: "assistant" });

//   // End streaming
//   res.end();
// };

export const chatNow2 = async (req, res) => {
  const { history, query } = req.body;

  const question = query;

  const message = await getCompletion(
    "asst_r3IdbkkvIkPVcFK0Yat6rp31",
    threadId.thread_id,
    threadId.client,
    res,
    question
  );

  try {
    message;
  } catch (error) {
    console.error("Error:", error);
    res.status(500).send("Internal server error");
  }

  // return res.status(200).json({
  //   role: "assistant",
  //   content: message,
  //   links: [""],
  // });
};

export const uploadTrain = async (req, res) => {
  const files = req.files;
  const { name, prompt } = req.body;
  let fileNames = files.map((file) => file.originalname);
  // console.log(fileNames);

  const VECTOR_STORE_PATH = name.split(" ").join("");
  let combinedText = "";

  const processPDF = async (fileIndex) => {
    if (fileIndex >= files.length) {
      // fs.writeFileSync(`${outputFileName}.txt`, combinedText);

      // const text = fs.readFileSync(txtPath, "utf8");
      const textSplitter = new RecursiveCharacterTextSplitter({
        chunkSize: 2000,
        chunk_overlap: 200,
        separators: [" ", ",", "\n"],
      });
      let vectorStore;

      const docs = await textSplitter.createDocuments([combinedText]);
      vectorStore = await HNSWLib.fromDocuments(docs, new OpenAIEmbeddings());
      await vectorStore.save(VECTOR_STORE_PATH);

      const result = createRecord(
        name,
        fileNames.join("-*-"),
        VECTOR_STORE_PATH,
        prompt,
        0
      );

      res.status(201).send("Saved Successfully.");
      return;
    }

    const filePath = files[fileIndex].path;
    pdfExtract.extract(filePath, {}, (err, data) => {
      if (err) {
        res
          .status(500)
          .send(
            `Error processing file ${files[fileIndex].originalname}: ${err}`
          );
        return;
      }

      data.pages.forEach((page) => {
        combinedText += page.content.map((item) => item.str).join("\n\n ");
      });

      fs.unlinkSync(filePath); // Remove the processed file
      processPDF(fileIndex + 1);
    });
  };
  processPDF(0);
};

export const getDefaultModel = async (req, res) => {
  const data = await getRecord();
  return res.status(200).json(data);
};

export const getAllModels = async (req, res) => {
  const data = await getAllRecords();

  return res.status(200).json(data);
};

export const setDefaultModels = async (req, res) => {
  const { id } = req.body;
  const result = await defaultRecord(id);
  return res.status(200).json({ message: result });
};

export const editModel = async (req, res) => {
  const { id, prompt } = req.body;
  const result = await updateRecord(id, prompt);
  return res.status(200).json({ message: result });
};

export const deleteModel = async (req, res) => {
  const { id, path } = req.body;
  const result = await deleteRecord(id, path);
  return res.status(200).json({ message: result });
};

export const AudioQuestion = async (req, res) => {
  const data = await STT(req.file.path);
  fs.unlinkSync(req.file.path);
  return res.status(200).json({ text: data });
};
