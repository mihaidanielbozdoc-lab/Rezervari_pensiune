import express from "express";
import cors from "cors";
import "dotenv/config";
import pool from "./db.js";
import router from "./routes.js";
import { HttpError } from "./validation.js";

const app = express();
const port = Number(process.env.PORT || 3001);

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "20kb" }));
app.get("/api/health", (_req, res, next) => {
  pool.query("SELECT 1")
    .then(() => res.json({ status: "ok", database: "connected" }))
    .catch(next);
});
app.use("/api", router);
app.use((_req, res) => res.status(404).json({ error: "Endpoint-ul solicitat nu există." }));
app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Camera selectată nu există." });
  if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
    return res.status(409).json({ error: "Elementul nu poate fi șters deoarece este folosit de o rezervare sau de o perioadă de disponibilitate." });
  }
  if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Există deja o înregistrare cu aceleași date unice." });
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Corpul cererii nu conține JSON valid." });
  console.error(error);
  return res.status(500).json({ error: "Eroare internă a serverului." });
});

app.listen(port, () => {
  console.log(`API-ul pensiunii rulează la http://localhost:${port}`);
});
