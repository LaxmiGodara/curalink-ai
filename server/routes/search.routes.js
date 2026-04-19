import { Router } from "express";
import { handleSearch } from "../controllers/search.controller.js";

const router = Router();

router.post("/", handleSearch);

export default router;
