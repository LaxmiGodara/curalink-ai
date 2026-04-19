import { useStore } from "../store/useStore";
import ChatThread from "../components/ChatThread";

const Conversation = ({ embedded = false }) => {
  const chat = useStore((state) => state.chat);
  const loading = useStore((state) => state.loading);
  const hasSearched = useStore((state) => state.hasSearched);

  return (
    <article className={embedded ? "panel chat-panel embedded-chat-panel" : "panel chat-panel"}>
      <div className="panel-header">
        <div>
          <p className="panel-kicker">Chat History</p>
          <h2>Research Chat History</h2>
        </div>
      </div>
      <ChatThread chat={chat} loading={loading} hasSearched={hasSearched} />
    </article>
  );
};

export default Conversation;
