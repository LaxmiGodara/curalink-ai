import { useLocation, useNavigate } from "react-router-dom";
import { useStore } from "../store/useStore";

const menuItems = [
  { label: "Publications", path: "/publications" },
  { label: "Clinical Trials", path: "/trials" },
  { label: "AI Reasoning", path: "/reasoning" },
  { label: "Evidence", path: "/evidence" },
  { label: "Chat History", path: "/conversation", alwaysEnabled: true },
];

const MenuBar = ({ disabled }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const activeMenuPath = useStore((state) => state.activeMenuPath);
  const setActiveMenuPath = useStore((state) => state.setActiveMenuPath);

  return (
    <nav className="menu-sidebar" aria-label="Primary">
      {menuItems.map((item) => (
        <button
          key={item.path}
          type="button"
          className={`menu-item ${
            (location.pathname === item.path ||
              (location.pathname === "/" && activeMenuPath === item.path))
              ? "active"
              : ""
          }`}
          disabled={!item.alwaysEnabled && disabled}
          onClick={() => {
            setActiveMenuPath(item.path);
            navigate(item.path);
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
};

export default MenuBar;
