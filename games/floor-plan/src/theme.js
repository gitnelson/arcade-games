// ======================= BRAND AND TEXT CONFIG: edit this block to re-skin =======================
// Everything a re-brand needs is here. In the built HTML this block sits at the top of the first
// <script>, so it can be edited there directly without rebuilding.
var FP_THEME = {
  title: "Floor Plan",
  logo: "",                       // paste a data:image/svg+xml;base64,... URI here to show a logo top left
  mode: "daily",                  // "daily" = the same book for everyone on a given date. "random" = a new book every load.
  pages: 4,                       // pages in a book (desk counts run 3, 4, 4, 5; more pages repeat the hardest)
  volume: 0.7,                    // overall loudness, 0 to 1
  musicOn: true,                  // the quiet music bed; the Sound button mutes everything
  colors: {
    accent: "#FD5108",            // primary button, habit card, stamp ink, memo keylines
    onAccent: "#1B1D21",          // text on the accent color
    ink: "#23262B", page: "#FBF3EC", core: "#FFFAF5", edge: "#CBD1D6", surround: "#23262B"
  },
  // The thinking habit shown above the memos, one per page (later pages reuse the last one).
  // "habit" is the highlighted line, "ask" is the question under it.
  lessons: [
    { habit: "Start with the tightest memo", ask: "Which memo rules out the most desks?" },
    { habit: "Combine two memos", ask: "Which two memos name the same colleague?" },
    { habit: "Check every memo before you stamp", ask: "Does your plan hold against each memo in turn?" },
    { habit: "Use all three habits", ask: "Tightest memo first, combine, then check them all." }
  ],
  habitWrong: "Check every memo before you stamp.",        // shown after a wrong stamp
  stampClean: "Clean page",       // stamped when a page is solved on the first try
  stampSolved: "Solved",
  stampWrong: "Not yet"
};
// ==================================== END OF CONFIG BLOCK ========================================
