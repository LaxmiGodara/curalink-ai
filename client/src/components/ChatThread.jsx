import { parseAiSummarySections } from "../utils/summary";

const ChatThread = ({ chat = [], loading = false, hasSearched = false }) => {
  if (loading && !chat.length) {
    return (
      <div className="chat-thread">
        <article className="chat-bubble assistant-bubble">
          <p className="chat-role">Assistant</p>
          <p className="muted-text">Reviewing publications, trials, and prior context...</p>
        </article>
      </div>
    );
  }

  if (!chat.length) {
    return (
      <p className="panel-empty">
        {hasSearched
          ? "No conversation history is available yet."
          : "Start with a medical question to open the research conversation."}
      </p>
    );
  }

  return (
    <div className="chat-thread">
      {chat.map((entry, index) => {
        const isAssistant = entry.role === "assistant";
        const sections = isAssistant
          ? parseAiSummarySections(entry.content).filter((section) => section.content)
          : [];

        return (
          <article
            className={`chat-bubble ${
              isAssistant ? "assistant-bubble" : "user-bubble"
            }`}
            key={`${entry.role}-${index}`}
          >
            <p className="chat-role">{isAssistant ? "Assistant" : "You"}</p>
            {isAssistant ? (
              <div className="assistant-sections">
                {sections.map((section) => (
                  <section className="assistant-section" key={section.title}>
                    <h3>{section.title}</h3>
                    <p>{section.content}</p>
                  </section>
                ))}
              </div>
            ) : (
              <p className="muted-text">{entry.content}</p>
            )}
          </article>
        );
      })}
      {loading ? (
        <article className="chat-bubble assistant-bubble typing-bubble">
          <p className="chat-role">Assistant</p>
          <p className="muted-text">Updating the medical evidence...</p>
        </article>
      ) : null}
    </div>
  );
};

export default ChatThread;
