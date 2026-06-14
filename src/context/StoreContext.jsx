import { createContext, useContext, useMemo, useState } from 'react';
import { seedTrees } from '../data/trees/index.js';
import {
  enrollments as seedEnrollments,
  progressByStudent as seedProgress,
  videoSubmissions as seedVideos,
  messagesByThread as seedMessages,
  students,
  getUser,
} from '../data/users.js';
import {
  enrichNodes, treeEdges, treeStats, recomputeProgress,
  createTreeDef, createNodeDef, wouldCycle, uid,
} from '../data/treeUtils.js';

const StoreContext = createContext(null);

const THUMBS = ['#1f6feb', '#0d9488', '#7c3aed', '#b45309', '#059669', '#db2777', '#0ea5e9'];

export function StoreProvider({ children }) {
  // Trees are STATE (the no-code builder mutates them), progress holds only
  // facts (completed / in_progress) — locked/available derive at read time,
  // so a curriculum edit instantly re-flows every student's unlock state.
  const [trees, setTrees] = useState(seedTrees);
  const [enrollments, setEnrollments] = useState(seedEnrollments);
  const [progress, setProgress] = useState(seedProgress);
  const [videos, setVideos] = useState(seedVideos);
  const [messages, setMessages] = useState(seedMessages);

  // ── progress fact helpers ─────────────────────────────────────────────────
  function setFact(studentId, treeId, nodeId, fact) {
    setProgress((prev) => {
      const byTree = { ...(prev[studentId] || {}) };
      const prog = { ...(byTree[treeId] || {}) };
      if (fact) prog[nodeId] = fact;
      else delete prog[nodeId];
      byTree[treeId] = prog;
      return { ...prev, [studentId]: byTree };
    });
  }

  // ── learning loop actions ────────────────────────────────────────────────

  // Student passes an auto-checked theory/test node.
  function completeTest(studentId, treeId, nodeId) {
    setFact(studentId, treeId, nodeId, { status: 'completed' });
  }

  // Student uploads a practice draft or exam attempt (mock recorder).
  function submitVideo(studentId, treeId, nodeId, type) {
    const count = videos.filter(
      (v) => v.studentId === studentId && v.treeId === treeId && v.nodeId === nodeId
    ).length;
    setVideos((prev) => [
      ...prev,
      {
        id: uid('v'),
        studentId, treeId, nodeId, type,
        status: 'pending',
        thumb: THUMBS[(studentId.length + count) % THUMBS.length],
        label: type === 'exam' ? 'Попытка зачёта' : `Дубль ${count + 1}`,
        duration: `0:${String(30 + ((count * 13) % 50)).padStart(2, '0')}`,
      },
    ]);
    setFact(studentId, treeId, nodeId, { status: 'in_progress' });
  }

  // Coach accepts an attempt (practice or exam) with a 1–5★ grade:
  // video → approved, node → completed with the rating.
  function acceptVideo(videoId, stars) {
    const video = videos.find((v) => v.id === videoId);
    if (!video) return;
    setVideos((prev) => prev.map((v) =>
      v.id === videoId ? { ...v, status: 'approved', rating: stars, compilation_ready: true } : v));
    setFact(video.studentId, video.treeId, video.nodeId, { status: 'completed', rating: stars });
  }

  // Coach rejects an attempt with a reason: video → rejected (reason stored as
  // feedback), node reopens. The caller also posts the reason to the node chat.
  function rejectVideo(videoId, reason) {
    const video = videos.find((v) => v.id === videoId);
    if (!video) return;
    setVideos((prev) => prev.map((v) =>
      v.id === videoId ? { ...v, status: 'rejected', feedback: reason } : v));
    setFact(video.studentId, video.treeId, video.nodeId, null);
  }

  function toggleCompilation(videoId) {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, compilation_ready: !v.compilation_ready } : v)));
  }

  function sendMessage(treeId, studentId, nodeId, msg) {
    const key = `${treeId}:${studentId}:${nodeId}`;
    setMessages((prev) => ({ ...prev, [key]: [...(prev[key] || []), msg] }));
  }

  // ── enrollment ───────────────────────────────────────────────────────────
  function enroll(studentId, treeId) {
    setEnrollments((prev) => {
      if (prev.some((e) => e.studentId === studentId && e.treeId === treeId)) return prev;
      const tree = trees[treeId];
      return [...prev, { studentId, treeId, coachId: tree?.authorId }];
    });
  }

  // ── no-code tree builder actions ─────────────────────────────────────────
  const patchTree = (treeId, fn) =>
    setTrees((prev) => (prev[treeId] ? { ...prev, [treeId]: fn(prev[treeId]) } : prev));

  function createTree(authorId) {
    const def = createTreeDef(authorId);
    setTrees((prev) => ({ ...prev, [def.id]: def }));
    return def.id;
  }

  const updateTree = (treeId, patch) => patchTree(treeId, (t) => ({ ...t, ...patch }));

  // Delete a tree with everything attached to it (enrollments, progress,
  // videos, node chats). Irreversible — the UI must confirm first.
  function deleteTree(treeId) {
    setTrees((prev) => {
      const next = { ...prev };
      delete next[treeId];
      return next;
    });
    setEnrollments((prev) => prev.filter((e) => e.treeId !== treeId));
    setProgress((prev) => {
      const next = {};
      for (const sid of Object.keys(prev)) {
        const { [treeId]: _removed, ...rest } = prev[sid];
        next[sid] = rest;
      }
      return next;
    });
    setVideos((prev) => prev.filter((v) => v.treeId !== treeId));
    setMessages((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(`${treeId}:`))));
  }

  function addNode(treeId, opts = {}) {
    const node = createNodeDef(opts);
    patchTree(treeId, (t) => ({ ...t, nodes: [...t.nodes, node] }));
    return node.id;
  }

  const updateNode = (treeId, nodeId, patch) =>
    patchTree(treeId, (t) => ({
      ...t,
      nodes: t.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    }));

  // Delete the node and strip it from other nodes' prerequisites.
  const deleteNode = (treeId, nodeId) =>
    patchTree(treeId, (t) => ({
      ...t,
      nodes: t.nodes
        .filter((n) => n.id !== nodeId)
        .map((n) => (n.prereqs.includes(nodeId)
          ? { ...n, prereqs: n.prereqs.filter((p) => p !== nodeId) }
          : n)),
    }));

  // Toggle the prerequisite edge from → to. Returns false if it would cycle.
  function toggleEdge(treeId, fromId, toId) {
    const tree = trees[treeId];
    if (!tree || fromId === toId) return false;
    const target = tree.nodes.find((n) => n.id === toId);
    if (!target) return false;
    if (!target.prereqs.includes(fromId) && wouldCycle(tree, fromId, toId)) return false;
    patchTree(treeId, (t) => ({
      ...t,
      nodes: t.nodes.map((n) =>
        n.id !== toId ? n : {
          ...n,
          prereqs: n.prereqs.includes(fromId)
            ? n.prereqs.filter((p) => p !== fromId)
            : [...n.prereqs, fromId],
        }),
    }));
    return true;
  }

  const addLevel = (treeId) =>
    patchTree(treeId, (t) => {
      const next = Math.max(0, ...t.levels.map((l) => l.level)) + 1;
      const palette = ['#36C26E', '#FFB020', '#2DD4FF', '#7C5CFF', '#FF4D6D', '#FFD23F'];
      return {
        ...t,
        levels: [...t.levels, { level: next, label: `УРОВЕНЬ ${next}`, color: palette[(next - 1) % palette.length] }],
      };
    });

  const updateLevel = (treeId, level, patch) =>
    patchTree(treeId, (t) => ({
      ...t,
      levels: t.levels.map((l) => (l.level === level ? { ...l, ...patch } : l)),
    }));

  // ── read API ─────────────────────────────────────────────────────────────
  const value = useMemo(() => {
    const progFor = (sid, tid) => progress[sid]?.[tid] || {};
    const tree = (tid) => trees[tid] || null;
    const videosFor = (sid, tid, nid) =>
      videos.filter((v) =>
        v.studentId === sid && (!tid || v.treeId === tid) && (!nid || v.nodeId === nid));
    const enrollmentsOf = (sid) => enrollments.filter((e) => e.studentId === sid);
    const coachEnrollments = (coachId) => enrollments.filter((e) => e.coachId === coachId);

    return {
      trees,
      tree,
      treeList: () => Object.values(trees),
      publishedTrees: () => Object.values(trees).filter((t) => t.status === 'published'),
      myTrees: (authorId) => Object.values(trees).filter((t) => t.authorId === authorId),

      enrollments,
      enrollmentsOf,
      isEnrolled: (sid, tid) => enrollments.some((e) => e.studentId === sid && e.treeId === tid),
      studentsOnTree: (tid) => enrollments.filter((e) => e.treeId === tid).map((e) => getUser(e.studentId)),
      // Coach's roster: one entry per (student, tree) pair.
      coachRoster: (coachId) =>
        coachEnrollments(coachId).map((e) => ({
          enrollment: e,
          student: getUser(e.studentId),
          tree: trees[e.treeId],
        })).filter((r) => r.student && r.tree),

      nodesFor: (sid, tid) => (trees[tid] ? enrichNodes(trees[tid], progFor(sid, tid)) : []),
      nodeOf: (tid, nid) => trees[tid]?.nodes.find((n) => n.id === nid) || null,
      edgesOf: (tid) => (trees[tid] ? treeEdges(trees[tid]) : []),
      stats: (sid, tid) =>
        trees[tid] ? treeStats(trees[tid], progFor(sid, tid), videos, sid) : null,
      derivedProgress: (sid, tid) =>
        trees[tid] ? recomputeProgress(trees[tid], progFor(sid, tid)) : {},

      videos,
      videosFor,
      videosForCoach: (coachId) => {
        const keys = new Set(coachEnrollments(coachId).map((e) => `${e.studentId}:${e.treeId}`));
        return videos.filter((v) => keys.has(`${v.studentId}:${v.treeId}`));
      },
      messagesFor: (tid, sid, nid) => messages[`${tid}:${sid}:${nid}`] || [],

      completeTest, submitVideo, acceptVideo, rejectVideo, toggleCompilation, sendMessage,
      enroll,
      createTree, updateTree, deleteTree, addNode, updateNode, deleteNode, toggleEdge, addLevel, updateLevel,

      allStudents: students,
    };
  }, [trees, enrollments, progress, videos, messages]); // eslint-disable-line react-hooks/exhaustive-deps

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
