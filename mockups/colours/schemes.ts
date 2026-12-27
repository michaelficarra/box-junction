import type { Scheme } from './palette.ts';

// The accents of popular colour schemes for editors and terminals, exactly as they were published, apart from any that are
// black or dark grey. They come from these
// collections, which are both under the MIT licence, except where a scheme has a note of its own:
//   https://github.com/tinted-theming/schemes
//   https://github.com/mbadolato/iTerm2-Color-Schemes

/** Levels to try the colours on, from quiet to crowded. */
export const LEVELS = [{ id: '5qDlCv3', vehicles: 8 }, { id: 'VVmw6QW', vehicles: 10 }, { id: 'W8YcMcC', vehicles: 13 }] as const;

/** The schemes, sorted from the softest colours to the strongest, apart from the first and last groups. */
export const GROUPS: readonly { name: string; schemes: readonly Scheme[] }[] = [
  { name: 'Base16 Eighties', schemes: [
    { id: 'base16-eighties', name: 'Base16 Eighties', light: '#d3d0c8', accents: ['#f2777a', '#f99157', '#ffcc66', '#99cc99', '#66cccc', '#6699cc', '#cc99cc', '#d27b53'] },
  ] },
  { name: 'Muted', schemes: [
    { id: 'zenburn', name: 'Zenburn', light: '#dcdccc', accents: ['#dca3a3', '#dfaf8f', '#e0cf9f', '#5f7f5f', '#93e0e3', '#7cb8bb', '#dc8cc3', '#7d5d5d', '#f0dfaf', '#60b48a', '#8cd0d3', '#5d6d7d', '#c3bf9f', '#94bff3', '#ec93d3'] },
    { id: 'base16-ocean', name: 'Base16 Ocean', light: '#c0c5ce', accents: ['#bf616a', '#d08770', '#ebcb8b', '#a3be8c', '#96b5b4', '#8fa1b3', '#b48ead', '#ab7967'] },
    { id: 'nord', name: 'Nord', light: '#e5e9f0', accents: ['#bf616a', '#d08770', '#ebcb8b', '#a3be8c', '#88c0d0', '#81a1c1', '#b48ead', '#5e81ac'] },
    { id: 'iceberg', name: 'Iceberg', light: '#c6c8d1', accents: ['#e27878', '#e2a478', '#b4be82', '#89b8c2', '#84a0c6', '#a093c7', '#e98989', '#e9b189', '#c0ca8e', '#95c4ce', '#91acd1', '#ada0d3'] },
    { id: 'twilight', name: 'Twilight', light: '#a7a7a7', accents: ['#cf6a4c', '#cda869', '#f9ee98', '#8f9d6a', '#afc4db', '#7587a6', '#9b859d', '#9b703f'] },
    { id: 'tomorrow-night', name: 'Tomorrow Night', light: '#c5c8c6', accents: ['#cc6666', '#de935f', '#f0c674', '#b5bd68', '#8abeb7', '#81a2be', '#b294bb', '#a3685a'] },
    { id: 'rose-pine', name: 'Rosé Pine', light: '#e0def4', accents: ['#eb6f92', '#f6c177', '#ebbcba', '#31748f', '#9ccfd8', '#c4a7e7', '#524f67'] },
    { id: 'jellybeans', name: 'Jellybeans', light: '#dedede', accents: ['#e27373', '#ffba7b', '#94b979', '#00988e', '#97bedc', '#e1c0fa', '#ffa1a1', '#ffdca0', '#bddeab', '#1ab2a8', '#b1d8f6', '#fbdaff'] },
    { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', light: '#cdd6f4', accents: ['#f38ba8', '#fab387', '#f9e2af', '#a6e3a1', '#94e2d5', '#89b4fa', '#cba6f7', '#f2cdcd', '#f5c2e7', '#f7aec2', '#fcd682', '#c2ecbf', '#b1eae1', '#aeccfc', '#f398da'] },
    { id: 'nightfox', name: 'Nightfox', light: '#cdcecf', accents: ['#c94f6d', '#dbc074', '#81b29a', '#63cdcf', '#719cd6', '#9d79d6', '#d16983', '#e0c989', '#8ebaa4', '#7ad5d6', '#86abdc', '#baa1e2'] },
    { id: 'kanagawa', name: 'Kanagawa', light: '#dcd7ba', accents: ['#c34043', '#ffa066', '#c0a36e', '#76946a', '#6a9589', '#7e9cd8', '#957fb8', '#d27e99', '#e82424', '#e6c384', '#98bb6c', '#7aa89f', '#7fb4ca', '#938aa9'] },
    { id: 'oceanic-next', name: 'Oceanic Next', light: '#c0c5ce', accents: ['#ec5f67', '#f99157', '#fac863', '#99c794', '#5fb3b3', '#6699cc', '#c594c5', '#ab7967'] },
  ] },
  { name: 'Balanced', schemes: [
    { id: 'everforest', name: 'Everforest', light: '#d3c6aa', accents: ['#e67e80', '#e69875', '#dbbc7f', '#a7c080', '#83c092', '#7fbbb3', '#d699b6', '#9da9a0', '#f85552', '#dfa000', '#8da101', '#35a77c', '#3a94c5', '#df69ba'] },
    { id: 'one-dark', name: 'One Dark', light: '#abb2bf', accents: ['#e06c75', '#d19a66', '#e5c07b', '#98c379', '#56b6c2', '#61afef', '#c678dd', '#be5046'] },
    { id: 'tokyo-night', name: 'Tokyo Night', light: '#a9b1d6', accents: ['#c0caf5', '#a9b1d6', '#0db9d7', '#9ece6a', '#b4f9f8', '#2ac3de', '#bb9af7', '#f7768e', '#ff7a93', '#ff9e64', '#73daca', '#7dcfff', '#89ddff', '#e0af68', '#7aa2f7', '#ff899d', '#faba4a', '#9fe044', '#a4daff', '#8db0ff', '#c7a9ff'] },
    { id: 'papercolor', name: 'PaperColor', light: '#9e9e9e', accents: ['#ff5faf', '#d7af5f', '#ffaf00', '#5faf5f', '#00afaf', '#5fafd7', '#af87d7', '#af005f'] },
    { id: 'monokai-pro', name: 'Monokai Pro', light: '#fcfcfa', accents: ['#ff6188', '#ffd866', '#a9dc76', '#78dce8', '#fc9867', '#ab9df2'] },
    { id: 'gruvbox', name: 'Gruvbox', light: '#d5c4a1', accents: ['#fb4934', '#fe8019', '#fabd2f', '#b8bb26', '#8ec07c', '#83a598', '#d3869b', '#d65d0e', '#cc241d', '#d79921', '#98971a', '#689d6a', '#458588', '#b16286'] },
    { id: 'flexoki', name: 'Flexoki', light: '#cecdc3', accents: ['#d14d41', '#d0a215', '#879a39', '#3aa99f', '#4385be', '#ce5d97', '#af3029', '#ad8301', '#66800b', '#24837b', '#205ea6', '#a02f6f'] },
    { id: 'aura', name: 'Aura', light: '#edecee', accents: ['#ff6767', '#ffca85', '#61ffca', '#a277ff'] },
    { id: 'horizon', name: 'Horizon', light: '#d5d8da', accents: ['#e95678', '#fab795', '#29d398', '#59e1e3', '#26bbd9', '#ee64ac', '#ec6a88', '#fbc3a7', '#3fdaa4', '#6be4e6', '#3fc4de', '#f075b5'] },
    { id: 'ayu-mirage', name: 'Ayu Mirage', light: '#cccac2', accents: ['#f28779', '#ffad66', '#ffd173', '#d5ff80', '#95e6cb', '#73d0ff', '#d4bfff', '#f27983', '#ff6666', '#ffcc66', '#87d963', '#5ccfe6', '#80b0ff', '#b692ff', '#ed8274', '#facc6e', '#87d96c', '#90e1c6', '#6dcbfa', '#dabafa', '#dfbfff'] },
    { id: 'night-owl', name: 'Night Owl', light: '#d6deeb', accents: ['#ef5350', '#addb67', '#22da6e', '#21c7a8', '#82aaff', '#c792ea', '#ffeb95', '#7fdbca'] },
    // From https://github.com/robb0wen/synthwave-vscode.
    { id: 'synthwave-84', name: 'Synthwave ’84', light: '#ffffff', accents: ['#fe4450', '#f97e72', '#fede5d', '#72f1b8', '#36f9f6', '#03edf9', '#ff7edb', '#b893ce', '#ff8b39'] },
    { id: 'wombat', name: 'Wombat', light: '#dedacf', accents: ['#ff615a', '#ebd99c', '#b1e969', '#82fff7', '#5da9f6', '#e86aff', '#f58c80', '#eee5b2', '#ddf88f', '#b7fff9', '#a5c7ff', '#ddaaff'] },
    { id: 'solarized', name: 'Solarized', light: '#93a1a1', accents: ['#dc322f', '#cb4b16', '#b58900', '#859900', '#2aa198', '#268bd2', '#6c71c4', '#d33682'] },
  ] },
  { name: 'Bright', schemes: [
    { id: 'github-dark', name: 'GitHub Dark', light: '#d1d7e0', accents: ['#ff7b72', '#ffa657', '#d29922', '#3fb950', '#39c5cf', '#58a6ff', '#be8fff', '#ffa198', '#e3b341', '#56d364', '#56d4dd', '#79c0ff', '#d2a8ff'] },
    { id: 'dracula', name: 'Dracula', light: '#f8f8f2', accents: ['#ff5555', '#ffb86c', '#f1fa8c', '#50fa7b', '#8be9fd', '#bd93f9', '#ff79c6', '#993333', '#ff6e6e', '#ffffa5', '#69ff94', '#a4ffff', '#d6acff', '#ff92df'] },
    { id: 'palenight', name: 'Palenight', light: '#959dcb', accents: ['#f07178', '#f78c6c', '#ffcb6b', '#c3e88d', '#89ddff', '#82aaff', '#c792ea', '#ff5370'] },
    { id: 'challenger-deep', name: 'Challenger Deep', light: '#cbe1e7', accents: ['#ff5458', '#ffb378', '#62d196', '#63f2f1', '#65b2ff', '#906cff', '#ff8080', '#ffe9aa', '#95ffa4', '#aaffe4', '#91ddff', '#c991e1'] },
    { id: 'github-light', name: 'GitHub Light', light: '#454c54', accents: ['#cf222e', '#953800', '#9a6700', '#116329', '#1b7c83', '#0969da', '#8250df', '#a40e26', '#633c01', '#1a7f37', '#3192aa', '#218bff', '#a475f9', '#4d2d00'] },
    { id: 'snazzy', name: 'Snazzy', light: '#e2e4e5', accents: ['#ff5c57', '#ff9f43', '#f3f99d', '#5af78e', '#9aedfe', '#57c7ff', '#ff6ac1', '#b2643c'] },
    { id: 'selenized', name: 'Selenized', light: '#adbcbc', accents: ['#fa5750', '#ed8649', '#dbb32d', '#75b938', '#41c7b9', '#4695f7', '#af88eb', '#f275be', '#ff665c', '#ebc13d', '#84c747', '#53d6c7', '#58a3ff', '#ff84cd'] },
    { id: 'cyberpunk', name: 'Cyberpunk', light: '#e5e5e5', accents: ['#ff7092', '#fffa6a', '#00fbac', '#86cbfe', '#00bfff', '#df95ff', '#ff8aa4', '#fff787', '#21f6bc', '#99d6fc', '#1bccfd', '#e6aefe'] },
    { id: 'monokai', name: 'Monokai', light: '#f8f8f2', accents: ['#f92672', '#fd971f', '#f4bf75', '#a6e22e', '#a1efe4', '#66d9ef', '#ae81ff', '#cc6633', '#e6db74'] },
    { id: 'srcery', name: 'Srcery', light: '#fce8c3', accents: ['#ef2f27', '#fbb829', '#519f50', '#0aaeb3', '#2c78bf', '#e02c6d', '#f75341', '#fed06e', '#98bc37', '#2be4d0', '#68a8e4', '#ff5c8f'] },
    { id: 'material', name: 'Material', light: '#eeffff', accents: ['#f07178', '#f78c6c', '#ffcb6b', '#c3e88d', '#89ddff', '#82aaff', '#c792ea', '#ff5370', '#b7141f', '#f6981e', '#457b24', '#0e717c', '#134eb2', '#701aa2', '#e83b3f', '#ffea2e', '#7aba3a', '#26bbd1', '#54a4f3', '#aa4dbc'] },
    { id: 'vs-code-dark-plus', name: 'VS Code Dark+', light: '#c5c5c5', accents: ['#cd3131', '#e5e510', '#3b8eea', '#0dbc79', '#11a8cd', '#2472c8', '#bc3fbc', '#661818', '#f14c4c', '#f5f543', '#23d18b', '#29b8db', '#d670d6'] },
    { id: 'catppuccin-latte', name: 'Catppuccin Latte', light: '#4c4f69', accents: ['#d20f39', '#fe640b', '#df8e1d', '#40a02b', '#179299', '#1e66f5', '#8839ef', '#dd7878', '#ea76cb', '#e7103f', '#e49931', '#46b02f', '#19a1a8', '#3878f6', '#ef95d7'] },
    { id: 'apple-system', name: 'Apple system', light: '#ffffff', accents: ['#cc372e', '#cdac08', '#26a439', '#479ec2', '#0869cb', '#9647bf', '#ff453a', '#ffd60a', '#32d74b', '#76d6ff', '#0a84ff', '#bf5af2'] },
    { id: 'outrun', name: 'Outrun', light: '#d0d0fa', accents: ['#ff4242', '#fc8d28', '#f3e877', '#59f176', '#0ef0f0', '#66b0ff', '#f10596', '#f003ef'] },
    { id: 'cobalt2', name: 'Cobalt2', light: '#ffffff', accents: ['#ff0000', '#ffe50a', '#38de21', '#00bbbb', '#1460d2', '#ff005d', '#f40e17', '#edc809', '#3bd01d', '#6ae3fa', '#5555ff', '#ff55ff'] },
  ] },
  { name: 'Terminals and consoles', schemes: [
    { id: 'tango', name: 'Tango', light: '#ffffff', accents: ['#cc0000', '#c4a000', '#4e9a06', '#06989a', '#3465a4', '#75507b', '#ef2929', '#fce94f', '#8ae234', '#34e2e2', '#729fcf', '#ad7fa8'] },
    { id: 'pico-8', name: 'PICO-8', light: '#5f574f', accents: ['#ff004d', '#ffa300', '#fff024', '#00e756', '#29adff', '#83769c', '#ff77a8', '#ffccaa'] },
    // From the defaults of https://github.com/microsoft/terminal.
    { id: 'windows-campbell', name: 'Windows Campbell', light: '#cccccc', accents: ['#c50f1f', '#c19c00', '#13a10e', '#3a96dd', '#0037da', '#881798', '#e74856', '#f9f1a5', '#16c60c', '#61d6d6', '#3b78ff', '#b4009e'] },
    { id: 'linux-console', name: 'Linux console', light: '#aaaaaa', accents: ['#aa0000', '#ff5555', '#ffff55', '#00aa00', '#00aaaa', '#5555ff', '#ff55ff', '#aa5500', '#0d0db7', '#aa00aa', '#55ff55', '#55ffff'] },
    // From the defaults of https://invisible-island.net/xterm/.
    { id: 'xterm', name: 'xterm', light: '#e5e5e5', accents: ['#cd0000', '#cdcd00', '#00cd00', '#00cdcd', '#0000ee', '#cd00cd', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#5c5cff', '#ff00ff'] },
  ] },
];

export const SCHEMES: readonly Scheme[] = GROUPS.flatMap(({ schemes }) => schemes);
