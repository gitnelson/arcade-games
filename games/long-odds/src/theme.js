// ======================= BRAND AND TEXT CONFIG: edit this block to re-skin =======================
// Everything a re-brand needs is here. In the built HTML this block sits at the top of the first
// <script>, so it can be edited there directly without rebuilding.
var LO_THEME = {
  title: "Long Odds",
  logo: "",                       // paste a data:image/svg+xml;base64,... URI here to show a logo top left
  mode: "turns",                  // "turns" = 10 turns (4 guided), 2 drafts and a finale. "death" = play until one side is out.
  timerOn: true,                  // false starts with the fuse off (the player can still switch it on)
  volume: 0.7,                    // overall loudness, 0 to 1
  colors: {
    accent: "#FD5108", accentLight: "#FFB45A", accentPale: "#FFE0A8", accentDark: "#7A2A08",
    gold: "#E9C27A", rival: "#7FB6C9", good: "#5FE08C", bad: "#FF4B3A", ink: "#0B1118", text: "#F4EAD8"
  },
  rivalName: "Murphy", rivalTag: "What can go wrong",
  playerName: "You", playerTag: "Engagement lead",
  // Shown on a risk or a move card called right. Set praiseOn to false to show a plain "Right call" instead.
  praiseOn: true,
  praise: ["Nice!", "Good call!", "Oh yeah!", "Sharp!", "Clean read!", "Spot on!"]
};
// ==================================== END OF CONFIG BLOCK ========================================
