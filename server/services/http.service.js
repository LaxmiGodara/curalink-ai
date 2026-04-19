import http from "http";
import https from "https";
import axios from "axios";

const httpAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 8,
  scheduling: "lifo",
});

const httpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 8,
  scheduling: "lifo",
});

export const httpClient = axios.create({
  timeout: 10000,
  httpAgent,
  httpsAgent,
  headers: {
    "User-Agent": "CuraLink-AI/1.0",
    Accept: "application/json, text/plain, */*",
  },
});
