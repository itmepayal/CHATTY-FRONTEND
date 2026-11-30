import {
  Atom,
  Bolt,
  Boxes,
  Code2,
  Database,
  GitFork,
  Network,
  Server,
} from "lucide-react";

export const TECHNOLOGIES = [
  { name: "React", role: "UI Component Library", group: "Frontend", icon: Atom },
  { name: "Vite", role: "Fast Build Tool", group: "Frontend", icon: Bolt },
  { name: "Node.js", role: "JavaScript runtime", group: "Backend", icon: Server },
  { name: "Express", role: "Backend API Framework", group: "Backend", icon: Code2 },
  { name: "MongoDB", role: "NoSQL Database", group: "Backend", icon: Database },
  { name: "Mongoose", role: "Database Modeling Layer", group: "Backend", icon: Boxes },
  { name: "Socket.IO", role: "Real-time Event Communication", group: "Realtime", icon: Network },
  { name: "WebRTC", role: "Peer-to-Peer Media Communication", group: "Realtime", icon: GitFork },
];
