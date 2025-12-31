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
const port = 4244;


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
 
  clients.forEach(clientt => clientt.res.write(`data: ${JSON.stringify(responseObject)}\n\n`))
}

export const getCompletion = async (
  assistant_id,
  thread_id,
  openai,
  user_input,
  debug = false
) => {
  if (debug) {
    console.log("Getting completion...");
  }

  const message = await openai.beta.threads.messages.create(thread_id, {
    role: "user",
    content: user_input,
  });
  const stream = openai.beta.threads.runs
    .createAndStream(thread_id, {
      assistant_id: assistant_id, // Ensure this variable is correctly defined
    })
    .on("textCreated", (text) => {
      // console.log("textCreated event:", text);
      sendEventsToAll(streamedResponseArray, "textCreated")
    })
    .on("textDelta", (textDelta) => {
      // console.log("textDelta event:", textDelta.value);
      streamedResponseArray+=textDelta.value
      // console.log(streamedResponseArray);
      sendEventsToAll(streamedResponseArray, "textDelta")
    })
    .on("end", () => {
      console.log("Stream ended");
      clients = [] //clean up client array
      streamedResponseArray = '' //clean up streama array for new request
    });

  
};


// instantiate open ai
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});



app.post("/api/openai/chatbot", async (req, res) => {
  const { history, query, thread_id } = req.body;

  const question = query;
  const threadId = thread_id;

 


  
  if (threadId != "" && threadId != null) { 
    try {
      await getCompletion(
        "asst_r3IdbkkvIkPVcFK0Yat6rp31",
        threadId,
        openai,
        question
      );
      res.status(200).json({ threadId: threadId });
      // console.log("sent messaging response")
    } catch (error) {
      // console.error("Error:", error);
      res.status(500).send("Internal server error");
    }
  }
  else {
    const createdThread = await createThread(openai);
    try {
      await getCompletion(
        "asst_r3IdbkkvIkPVcFK0Yat6rp31",
        createdThread.thread_id,
        openai,
        question
      );
      res.status(200).json({ threadId: createdThread.thread_id });
      // console.log("sent messaging response")
    } catch (error) {
      // console.error("Error:", error);
      res.status(500).send("Internal server error");
    }
    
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

  
  const newClient = {
    res,
  };
  clients.push(newClient);

  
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
