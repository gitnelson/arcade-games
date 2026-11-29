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
    accent: "#B4481C",            // primary button, stamp ink, memo tabs (keep it dark enough for cream text)
    ink: "#4A3426", page: "#EFE0C2", core: "#FBF6EA", edge: "#D9C49C", surround: "#2A1A12"
  },
  stampClean: "Clean page",       // stamped when a page is solved on the first try
  stampSolved: "Solved",
  stampWrong: "Not yet"
};
// ==================================== END OF CONFIG BLOCK ========================================
