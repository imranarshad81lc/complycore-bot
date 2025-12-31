import sqlite3 from "sqlite3";
const db = new sqlite3.Database("vector_data.sqlite");

// const sql = "SELECT * FROM records WHERE Status = TRUE LIMIT 1";
// db.get(sql, (err, row) => {
//   if (err) {
//     return console.error(err.message);
//   }
//   console.log(row);
// });

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS records (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Source TEXT NOT NULL,
  Path TEXT NOT NULL,
  Prompt TEXT NOT NULL,
  Status BOOLEAN NOT NULL DEFAULT 0,
  createdAt DATE NOT NULL,
  updatedAt DATE NOT NULL
  )`);
  //   db.run(`
  //   INSERT INTO records (Name, Path, Prompt, Status, createdAt, updatedAt)
  // VALUES ('Gas Manual 15-1-2024', 'extracted_text', 'Hello! I am natural Gas rules and regulations expert, ask me anything regarding that.', 1, ${date2}, ${date2});  `);
});

db.close();
