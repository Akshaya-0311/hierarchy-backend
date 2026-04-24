import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());

// ── Identity (fill in your own details) ──────────────────────────────────────
const USER_ID = "akshaya_11032006";
const EMAIL_ID = "ag2008@srmist.edu.in";
const ROLL_NUMBER = "RA2311003040073";
// ─────────────────────────────────────────────────────────────────────────────

const VALID_EDGE = /^[A-Z]->[A-Z]$/;

function parseAndValidate(data) {
  const seen = new Set();
  const validEdges = [];
  const invalid = [];
  const duplicates = [];
  const dupSet = new Set();

  for (let raw of data) {
    const entry = typeof raw === "string" ? raw.trim() : String(raw).trim();

    if (!VALID_EDGE.test(entry)) {
      invalid.push(entry); // safer
      continue;
    }

    const [parent, child] = entry.split("->");
    if (parent === child) {
      invalid.push(entry);
      continue;
    }

    const key = `${parent}->${child}`;
    if (seen.has(key)) {
      if (!dupSet.has(key)) {
        duplicates.push(key);
        dupSet.add(key);
      }
    } else {
      seen.add(key);
      validEdges.push({ parent, child, key });
    }
  }

  return { validEdges, invalid, duplicates };
}

function buildHierarchies(validEdges) {

  const childParentMap = new Map();
  const adjList = new Map();
  const allNodes = new Set();

  for (const { parent, child } of validEdges) {
    allNodes.add(parent);
    allNodes.add(child);

    if (childParentMap.has(child)) continue;
    childParentMap.set(child, parent);

    if (!adjList.has(parent)) adjList.set(parent, []);
    adjList.get(parent).push(child);
  }

  const roots = [...allNodes].filter(n => !childParentMap.has(n)).sort();

  const componentOf = new Map();
  let cid = 0;

  function assignComponent(node, id) {
    if (componentOf.has(node)) return;
    componentOf.set(node, id);
    for (const child of (adjList.get(node) || [])) assignComponent(child, id);
  }

  for (const r of roots) assignComponent(r, cid++);

  for (const n of allNodes) {
    if (!componentOf.has(n)) assignComponent(n, cid++);
  }

  const rootsByComp = new Map();
  for (const r of roots) {
    const id = componentOf.get(r);
    if (!rootsByComp.has(id)) rootsByComp.set(id, []);
    rootsByComp.get(id).push(r);
  }

  const cycleGroups = new Map();
  for (const [n, id] of componentOf) {
    if (!rootsByComp.has(id)) {
      if (!cycleGroups.has(id)) cycleGroups.set(id, []);
      cycleGroups.get(id).push(n);
    }
  }

  const hierarchies = [];

  for (const [compId, compRoots] of rootsByComp) {
    for (const root of compRoots) {
      const { tree, depth, hasCycle } = buildTree(root, adjList);
      const entry = { root, tree };

      if (hasCycle) {
        entry.has_cycle = true;
      } else {
        entry.depth = depth;
      }

      hierarchies.push(entry);
    }
  }

  for (const [, nodes] of cycleGroups) {
    const root = [...nodes].sort()[0];
    hierarchies.push({ root, tree: {}, has_cycle: true });
  }

  hierarchies.sort((a, b) => a.root.localeCompare(b.root));

  return hierarchies;
}

function buildTree(root, adjList) {
  const visited = new Set();
  const stack = new Set();
  let hasCycle = false;

  function dfs(node) {
    if (stack.has(node)) {
      hasCycle = true;
      return {};
    }

    if (visited.has(node)) return {};

    visited.add(node);
    stack.add(node);

    const subtree = {};
    for (const child of adjList.get(node) || []) {
      subtree[child] = dfs(child);
      if (hasCycle) break;
    }

    stack.delete(node);
    return subtree;
  }

  // ✅ FIX 1: run DFS first, then check cycle
  const subtree = dfs(root);

  if (hasCycle) {
    return { tree: {}, depth: 0, hasCycle: true };
  }

  const tree = { [root]: subtree };

  // ✅ FIX 2: depth using adjacency list (not object)
  function calcDepth(node) {
    const children = adjList.get(node) || [];
    if (children.length === 0) return 1;
    return 1 + Math.max(...children.map(c => calcDepth(c)));
  }

  const depth = calcDepth(root);

  return { tree, depth, hasCycle: false };
}

function buildSummary(hierarchies) {
  const nonCyclic = hierarchies.filter(h => !h.has_cycle);
  const cyclic = hierarchies.filter(h => h.has_cycle);

  let largestRoot = "";
  let maxDepth = -1;

  for (const h of nonCyclic) {
    if (h.depth > maxDepth || (h.depth === maxDepth && h.root < largestRoot)) {
      maxDepth = h.depth;
      largestRoot = h.root;
    }
  }

  return {
    total_trees: nonCyclic.length,
    total_cycles: cyclic.length,
    largest_tree_root: largestRoot,
  };
}

app.post("/bfhl", (req, res) => {
  const { data } = req.body;

  if (!Array.isArray(data)) {
    return res.status(400).json({ error: "data must be an array" });
  }

  const { validEdges, invalid, duplicates } = parseAndValidate(data);
  const hierarchies = buildHierarchies(validEdges);
  const summary = buildSummary(hierarchies);

  res.json({
    user_id: USER_ID,
    email_id: EMAIL_ID,
    college_roll_number: ROLL_NUMBER,
    hierarchies,
    invalid_entries: invalid,
    duplicate_edges: duplicates,
    summary,
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`BFHL API running on port ${PORT}`));