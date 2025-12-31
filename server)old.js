import express from "express";
import cors from "cors";
// import bodyParser, { text } from "body-parser";
import bodyParser from "body-parser";
import OpenAI from "openai";
import EventEmitter from "eventemitter3";
import path from "path";
import * as dotenv from "dotenv";
dotenv.config();
import { audioUpload } from "./middleware/audioUpload.js";

import {
  uploadTrain,
  // getCompletion,
  createThread,
  chatNow2,
  // streamUserRequest,
  AudioQuestion,
  getDefaultModel,
  getAllModels,
  setDefaultModels,
  editModel,
  deleteModel,
} from "./apiFunctions.js";
import { docUpload } from "./middleware/docUpload.js";
// import { STT } from "./audio.js";

const app = express();
app.use(cors());
app.use(bodyParser.urlencoded({ extended: true }));

var rawBodySaver = function (req, res, buf, encoding) {
  if (buf && buf.length) {
    req.rawBody = buf.toString(encoding || "utf8");
  }
};
app.use(bodyParser.json({ verify: rawBodySaver, extended: true }));

// const port = process.env.WEBSITES_PORT || 8080;
const port = 4241;


let streamedResponseArray = ''; //array containing response from api as it is being created by assistant
let clients = [];  //array to hold client info making request to /api/streamRequest
let facts = ["I am a very fortunate man"]

app.use(express.json());

app.post(
  "api/openai/AudioQuestion",
  audioUpload.single("Audio"),
  AudioQuestion
);

function sendEventsToAll(streamedResponseArray, textEvent) {
  const responseObject = {
    role: "assistant",
    content: streamedResponseArray,
    textEvent: textEvent
  };
  const formattedData = `${JSON.stringify(responseObject)}\n\n`;
  console.log("res event" + formattedData);
  // clients[0].res.write(`data: ${JSON.stringify(responseObject)}\n\n`);
  clients.forEach(client => client.res.write(`data: ${JSON.stringify(responseObject)}\n\n`))
}

export const getCompletion = async (
  assistant_id,
  thread_id,
  client,
  user_input,
  debug = false
) => {
  if (debug) {
    console.log("Getting completion...");
  }

  const message = await client.beta.threads.messages.create(thread_id, {
    role: "user",
    content: user_input,
  });
  const stream = client.beta.threads.runs
    .createAndStream(thread_id, {
      assistant_id: assistant_id, // Ensure this variable is correctly defined
    })
    .on("textCreated", (text) => {
      console.log("textCreated event:", text);
      sendEventsToAll(streamedResponseArray, "textCreated")
    })
    .on("textDelta", (textDelta) => {
      console.log("textDelta event:", textDelta.value);
      streamedResponseArray+=textDelta.value
      console.log(streamedResponseArray);
      sendEventsToAll(streamedResponseArray, "textDelta")
    })
    .on("end", () => {
      console.log("Stream ended");
      clients = [] //clean up client array
      streamedResponseArray = '' //clean up streama array for new request
    });

  // .on('toolCallCreated', (toolCall) => process.stdout.write(`\nassistant > ${toolCall.type}\n\n`))
  // .on('toolCallDelta', (toolCallDelta, snapshot) => {
  //   if (toolCallDelta.type === 'code_interpreter') {
  //     if (toolCallDelta.code_interpreter.input) {
  //       process.stdout.write(toolCallDelta.code_interpreter.input);
  //     }
  //     if (toolCallDelta.code_interpreter.outputs) {
  //       process.stdout.write("\noutput >\n");
  //       toolCallDelta.code_interpreter.outputs.forEach(output => {
  //         if (output.type === "logs") {
  //           process.stdout.write(`\n${output.logs}\n`);
  //         }
  //       });
  //     }
  //   }
  // });

  //     let run = await client.beta.threads.runs.create(thread_id, {
  //     assistant_id: assistant_id,
  //   });

  //   while (true) {
  //     while (run.status === "queued" || run.status === "in_progress") {
  //       run = await client.beta.threads.runs.retrieve(thread_id, run.id);
  //       await new Promise((resolve) => setTimeout(resolve, 1000));
  //     }

  //     const messages = await client.beta.threads.messages.list(thread_id);
  //     let message = messages.data[0].content[0].text.value;
  //     if (debug) {
  //       console.log(message);
  //     }
  //     return message;
  //   }
};

// const threadId = await createThread();
// console.log(threadId);

const threadId = await createThread();
console.log(threadId);

app.post("/api/openai/chatbot", async (req, res) => {
  const { history, query } = req.body;

  const question = query;

  const messaging = await getCompletion(
    "asst_r3IdbkkvIkPVcFK0Yat6rp31",
    threadId.thread_id,
    threadId.client,
    question
  );

  try {
    messaging
    res.status(200).json({ threadId: threadId.thread_id });
    console.log("sent messaging response")
  } catch (error) {
    console.error("Error:", error);
    res.status(500).send("Internal server error");
  }
});

app.get("/api/streamUserRequest", (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Connection': 'keep-alive',
    'Cache-Control': 'no-cache'
  });
  const data = `data: ${JSON.stringify(facts)}\n\n`;

  res.write(data);

  // // listen for "textDelta" event and Send partial text to the client

  // // const responseObject = {
  // //   role: "assistant",
  // //   content: streamedResponseArray.toString(),
  // // };
  const newClient = {
    res,
  };
  clients.push(newClient);

  // const formattedData = `${JSON.stringify(responseObject)}\n\n`;
  // console.log("res event" + formattedData);
  // res.write(formattedData);

  // emitter.on("textDelta", (data) => {
  //   const responseObject = { role: "assistant", content: data };
  //   const formattedData = `${JSON.stringify(responseObject)}\n\n`;
  //   console.log("res event" + formattedData);
  //   res.write(formattedData);

  // res.write(`role: assistant\n${formattedData}`);
  // res.write(JSON.stringify(
  //   {
  //     role: "assistant",
  //     content: data,
  //    }
  // ));
  // });
  req.on("close", () => {
    console.log("Client disconnected");
   
  });

  
});

app.get("/api/getDefaultModel", getDefaultModel);

app.get("/api/getAllModels", getAllModels);

app.post("/api/setDefaultModels", setDefaultModels);

app.post("/api/editModel", editModel);

app.post("/api/deleteModel", deleteModel);

app.post("/api/upload", docUpload.array("pdfFiles"), uploadTrain);

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

app.use(express.static(path.resolve("client", "build")));
app.get("/", (req, res) => {
  res.sendFile(path.resolve(__dirname, "client", "build", "index.html"));
});
