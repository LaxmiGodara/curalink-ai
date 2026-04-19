import Conversation from "../models/conversation.model.js";
import { isDatabaseReady } from "./database.service.js";

export const getRecentConversationContext = async ({
  conversationId,
  limit = 6,
}) => {
  if (!isDatabaseReady()) {
    return [];
  }

  const filters = conversationId ? { conversationId } : {};
  try {
    const conversations = await Conversation.find(filters)
      .select("conversationId patientName disease intent specificQuery location timestamp")
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    return conversations.reverse();
  } catch (error) {
    console.warn("Conversation context retrieval failed:", error.message);
    return [];
  }
};

export const saveConversation = async ({
  conversationId,
  patientName,
  disease,
  intent,
  specificQuery,
  location,
  expandedQuery,
  response,
  references = [],
}) => {
  if (!isDatabaseReady()) {
    return null;
  }

  try {
    return await Conversation.create({
      conversationId,
      patientName,
      disease,
      intent,
      specificQuery,
      location,
      query: expandedQuery,
      response,
      references,
      timestamp: new Date(),
    });
  } catch (error) {
    console.warn("Conversation save failed:", error.message);
    return null;
  }
};
