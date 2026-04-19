import axios from "axios";

const API_URL =
  process.env.REACT_APP_API_URL ||
  process.env.VITE_API_URL ||
  "http://localhost:5000";

const axiosClient = axios.create({
  baseURL: API_URL,
  timeout: 65000,
});

export default axiosClient;
