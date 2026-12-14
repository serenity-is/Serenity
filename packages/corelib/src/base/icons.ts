/**
 * Bootstrap contextual utility colors usable for icon/background styling.
 * Maps directly to `bg-*` / `text-*` CSS helper classes (e.g. `bg-primary`, `text-danger`).
 */
export type UtilityColor = "primary" | "secondary" | "success" | "danger" | "warning" | "info" | "light" | "dark" | "muted" | "white";


/**
 * Text color token for {@link textColor} / {@link faIcon} / {@link fabIcon}.
 * Extends {@link UtilityColor} with additional named CSS colors (`aqua`, `blue`, `fuschia`, `gray`, `green`, `light-blue`, `lime`, `maroon`, `navy`, `olive`, `orange`, `purple`, `red`, `teal`, `yellow`) that map to `text-*` utility classes.
 */
export type TextColor = UtilityColor | "aqua" | "blue" | "fuschia" | "gray" | "green" | "light-blue" | "lime" | "maroon" | "navy" | "olive" | "orange" | "purple" | "red" | "teal" | "yellow";


/**
 * Returns the Bootstrap background utility class for a {@link UtilityColor}.
 * @param color - Utility color token (e.g. `"primary"`, `"danger"`).
 * @returns CSS class name such as `"bg-primary"`.
 * @example
 * ```ts
 * bgColor("success"); // "bg-success"
 * ```
 */
export function bgColor(color: UtilityColor) {
    return "bg-" + color;
}

/**
 * Returns the text utility class for a {@link TextColor}.
 * @param color - Text color token.
 * @returns CSS class name such as `"text-primary"` or `"text-teal"`.
 * @example
 * ```ts
 * textColor("warning"); // "text-warning"
 * ```
 */
export function textColor(color: TextColor): string {
    return "text-" + color;
}

/**
 * Builds the CSS class string for a Font Awesome (solid/regular) icon.
 * @param key - Icon key from {@link faIconKey} (without the `fa-` prefix).
 * @param color - Optional {@link TextColor} appended as a `text-*` class.
 * @returns Class string such as `"fa fa-home"` or `"fa fa-home text-danger"`.
 * @example
 * ```ts
 * faIcon("home"); // "fa fa-home"
 * faIcon("home", "primary"); // "fa fa-home text-primary"
 * ```
 */
export function faIcon(key: faIconKey, color?: TextColor): string {
    return "fa fa-" + key + (color ? " " + textColor(color) : "");
}

/**
 * Builds the CSS class string for a Font Awesome Brands icon.
 * @param key - Brand icon key from {@link fabIconKey} (without the `fa-` prefix).
 * @param color - Optional {@link TextColor} appended as a `text-*` class.
 * @returns Class string such as `"fab fa-github"` or `"fab fa-github text-muted"`.
 * @example
 * ```ts
 * fabIcon("github"); // "fab fa-github"
 * ```
 */
export function fabIcon(key: fabIconKey, color?: TextColor): string {
    return "fab fa-" + key + (color ? " " + textColor(color) : "");
}

/**
 * Strongly-typed union of known Font Awesome class strings (`fa fa-*` or `fab fa-*`).
 * Provides compile-time completion for recognized icon names; use {@link AnyIconClass} to allow arbitrary strings as well.
 */
export type KnownIconClass = `fa fa-${faIconKey}` | `fab fa-${fabIconKey}`;

/**
 * Icon class type that accepts either a {@link KnownIconClass} (with completions) or any custom string class.
 * The `(string & {})` trick preserves autocomplete for known values while still allowing arbitrary classes.
 */
export type AnyIconClass = KnownIconClass | (string & {});

/**
 * Flexible icon class input accepted by {@link iconClassName}: a single {@link AnyIconClass} string or an array of them.
 */
export type IconClassName = AnyIconClass | (AnyIconClass[]);

/**
 * Normalizes an {@link IconClassName} to a single space-joined class string, adding a missing `fa` prefix.
 * @param icon - Single icon class or array of classes. Falsy/empty values are returned as-is.
 * @returns Normalized CSS class string suitable for an `<i>` element.
 * @remarks If `icon` starts with `fa-` but lacks an explicit `fa` token, `"fa "` is prepended.
 * @example
 * ```ts
 * iconClassName("fa-home"); // "fa fa-home"
 * iconClassName(["fa fa-home", "text-primary"]); // "fa fa-home text-primary"
 * ```
 */
export function iconClassName(icon: IconClassName): string {
    let klass = Array.isArray(icon) ? icon.join(" ") : icon;
    if (!klass)
        return klass;
    if (klass.startsWith('fa-') && klass.indexOf("fa ") < 0 && !klass.endsWith(" fa"))
        return 'fa ' + klass;
    return klass;
}

/*
Generated from https://icons8.com/line-awesome via following code
let c = Array.from(document.querySelectorAll('.icons__item')).map(x => x.querySelector('.icons__before i:not(.icons__arrow)').className).filter((x, i, a) => a && (a.indexOf(x) === i));
[false, true].map(b => { let l = 0; let a = c.filter(x => !!x.startsWith("fab ") == b).map(x => '"' + x.replace("fas fa-", "").replace("fab fa-", "") + '"').sort()
    .map((x)=>{if (l + x.length > 120) { l = 0; x = x + '\n' } l += x.length; return x}); 
     let t = (b && "fab") || "fa"; return `export type ${t}Icon =\n${a.join('|')};` }).join('\n\n');
*/
/**
 * Union of Font Awesome (solid/regular) icon keys (without the `fa-` prefix).
 * Generated from the Line-Awesome / Font Awesome catalog; used by {@link faIcon} and {@link KnownIconClass}.
 */
export type faIconKey =
    "ad" | "address-book" | "address-card" | "adjust" | "air-freshener" | "align-center" | "align-justify" | "align-left" | "align-right" | "allergies" | "ambulance"
    | "american-sign-language-interpreting" | "anchor" | "angle-double-down" | "angle-double-left" | "angle-double-right" | "angle-double-up"
    | "angle-down" | "angle-left" | "angle-right" | "angle-up" | "angry" | "ankh" | "apple-alt" | "archive" | "archway" | "arrow-alt-circle-down"
    | "arrow-alt-circle-left" | "arrow-alt-circle-right" | "arrow-alt-circle-up" | "arrow-circle-down" | "arrow-circle-left"
    | "arrow-circle-right" | "arrow-circle-up" | "arrow-down" | "arrow-left" | "arrow-right" | "arrow-up" | "arrows-alt" | "arrows-alt-h"
    | "arrows-alt-v" | "assistive-listening-systems" | "asterisk" | "at" | "atlas" | "atom" | "audio-description" | "award" | "baby" | "baby-carriage"
    | "backspace" | "backward" | "bacon" | "balance-scale" | "balance-scale-left" | "balance-scale-right" | "ban" | "band-aid" | "barcode"
    | "bars" | "baseball-ball" | "basketball-ball" | "bath" | "battery-empty" | "battery-full" | "battery-half" | "battery-quarter" | "battery-three-quarters"
    | "bed" | "beer" | "bell" | "bell-o" | "bell-slash" | "bezier-curve" | "bible" | "bicycle" | "biking" | "binoculars" | "biohazard" | "birthday-cake"
    | "blender" | "blender-phone" | "blind" | "blog" | "bold" | "bolt" | "bomb" | "bone" | "bong" | "book" | "book-dead" | "book-medical" | "book-open"
    | "book-reader" | "bookmark" | "border-all" | "border-none" | "border-style" | "bowling-ball" | "box" | "box-open" | "boxes" | "braille" | "brain"
    | "bread-slice" | "briefcase" | "briefcase-medical" | "broadcast-tower" | "broom" | "brush" | "bug" | "building" | "bullhorn" | "bullseye" | "burn"
    | "bus" | "bus-alt" | "business-time" | "calculator" | "calendar" | "calendar-alt" | "calendar-check" | "calendar-day" | "calendar-minus" | "calendar-plus"
    | "calendar-times" | "calendar-week" | "camera" | "camera-retro" | "campground" | "candy-cane" | "cannabis" | "capsules" | "car" | "car-alt"
    | "car-battery" | "car-crash" | "car-side" | "caret-down" | "caret-left" | "caret-right" | "caret-square-down" | "caret-square-left" | "caret-square-right"
    | "caret-square-up" | "caret-up" | "carrot" | "cart-arrow-down" | "cart-plus" | "cash-register" | "cat" | "certificate" | "chair"
    | "chalkboard" | "chalkboard-teacher" | "charging-station" | "chart-area" | "chart-bar" | "chart-line" | "chart-pie" | "check" | "check-circle"
    | "check-double" | "check-square" | "cheese" | "chess" | "chess-bishop" | "chess-board" | "chess-king" | "chess-knight" | "chess-pawn"
    | "chess-queen" | "chess-rook" | "chevron-circle-down" | "chevron-circle-left" | "chevron-circle-right" | "chevron-circle-up"
    | "chevron-down" | "chevron-left" | "chevron-right" | "chevron-up" | "child" | "church" | "circle" | "circle-notch" | "city" | "clinic-medical"
    | "clipboard" | "clipboard-check" | "clipboard-list" | "clock" | "clock-o" | "clone" | "closed-captioning" | "cloud" | "cloud-download-alt"
    | "cloud-meatball" | "cloud-moon" | "cloud-moon-rain" | "cloud-rain" | "cloud-showers-heavy" | "cloud-sun" | "cloud-sun-rain"
    | "cloud-upload-alt" | "cocktail" | "code" | "code-branch" | "coffee" | "cog" | "cogs" | "coins" | "columns" | "comment" | "comment-alt"
    | "comment-dollar" | "comment-dots" | "comment-medical" | "comment-slash" | "comments" | "comments-dollar" | "compact-disc" | "compass"
    | "compress" | "compress-arrows-alt" | "concierge-bell" | "cookie" | "cookie-bite" | "copy" | "copyright" | "couch" | "credit-card" | "crop"
    | "crop-alt" | "cross" | "crosshairs" | "crow" | "crown" | "crutch" | "cube" | "cubes" | "cut" | "database" | "deaf" | "democrat" | "desktop" | "dharmachakra"
    | "diagnoses" | "dice" | "dice-d20" | "dice-d6" | "dice-five" | "dice-four" | "dice-one" | "dice-six" | "dice-three" | "dice-two" | "digital-tachograph"
    | "directions" | "divide" | "dizzy" | "dna" | "dog" | "dollar-sign" | "dolly" | "dolly-flatbed" | "donate" | "door-closed" | "door-open"
    | "dot-circle" | "dove" | "download" | "drafting-compass" | "dragon" | "draw-polygon" | "drum" | "drum-steelpan" | "drumstick-bite" | "dumbbell"
    | "dumpster" | "dumpster-fire" | "dungeon" | "edit" | "egg" | "eject" | "ellipsis-h" | "ellipsis-v" | "envelope" | "envelope-o" | "envelope-open" | "envelope-open-text"
    | "envelope-square" | "equals" | "eraser" | "ethernet" | "euro-sign" | "exchange-alt" | "exclamation" | "exclamation-circle"
    | "exclamation-triangle" | "expand" | "expand-arrows-alt" | "external-link-alt" | "external-link-square-alt" | "eye" | "eye-dropper"
    | "eye-slash" | "fan" | "fast-backward" | "fast-forward" | "fax" | "feather" | "feather-alt" | "female" | "fighter-jet" | "file" | "file-alt" | "file-archive"
    | "file-audio" | "file-code" | "file-contract" | "file-csv" | "file-download" | "file-excel" | "file-excel-o" | "file-export" | "file-image" | "file-import"
    | "file-invoice" | "file-invoice-dollar" | "file-medical" | "file-medical-alt" | "file-pdf" | "file-pdf-o" | "file-powerpoint" | "file-prescription"
    | "file-signature" | "file-upload" | "file-text" | "file-text-o" | "file-video" | "file-word" | "fill" | "fill-drip" | "film" | "filter" | "fingerprint" | "fire"
    | "floppy-o" | "fire-alt" | "fire-extinguisher" | "first-aid" | "fish" | "fist-raised" | "flag" | "flag-checkered" | "flag-usa" | "flask" | "flushed" | "folder"
    | "folder-minus" | "folder-open" | "folder-open-o" | "folder-plus" | "font" | "football-ball" | "forward" | "frog" | "frown" | "frown-open" | "funnel-dollar" | "futbol"
    | "gamepad" | "gas-pump" | "gavel" | "gem" | "genderless" | "ghost" | "gift" | "gifts" | "glass-cheers" | "glass-martini" | "glass-martini-alt" | "glass-whiskey"
    | "glasses" | "globe" | "globe-africa" | "globe-americas" | "globe-asia" | "globe-europe" | "golf-ball" | "gopuram" | "graduation-cap"
    | "greater-than" | "greater-than-equal" | "grimace" | "grin" | "grin-alt" | "grin-beam" | "grin-beam-sweat" | "grin-hearts" | "grin-squint"
    | "grin-squint-tears" | "grin-stars" | "grin-tears" | "grin-tongue" | "grin-tongue-squint" | "grin-tongue-wink" | "grin-wink" | "grip-horizontal"
    | "grip-lines" | "grip-lines-vertical" | "grip-vertical" | "guitar" | "h-square" | "hamburger" | "hammer" | "hamsa" | "hand-holding"
    | "hand-holding-heart" | "hand-holding-usd" | "hand-lizard" | "hand-middle-finger" | "hand-paper" | "hand-peace" | "hand-point-down"
    | "hand-point-left" | "hand-point-right" | "hand-point-up" | "hand-pointer" | "hand-rock" | "hand-scissors" | "hand-spock" | "hands"
    | "hands-helping" | "handshake" | "hanukiah" | "hard-hat" | "hashtag" | "hat-cowboy" | "hat-cowboy-side" | "hat-wizard" | "haykal" | "hdd" | "heading"
    | "headphones" | "headphones-alt" | "headset" | "heart" | "heart-broken" | "heartbeat" | "helicopter" | "highlighter" | "hiking" | "hippo" | "history"
    | "hockey-puck" | "holly-berry" | "home" | "horse" | "horse-head" | "hospital" | "hospital-alt" | "hospital-symbol" | "hot-tub" | "hotdog" | "hotel"
    | "hourglass" | "hourglass-end" | "hourglass-half" | "hourglass-start" | "house-damage" | "hryvnia" | "i-cursor" | "ice-cream" | "icicles" | "icons"
    | "id-badge" | "id-card" | "id-card-alt" | "igloo" | "image" | "images" | "inbox" | "indent" | "industry" | "infinity" | "info" | "info-circle" | "italic"
    | "jedi" | "joint" | "journal-whills" | "kaaba" | "key" | "keyboard" | "khanda" | "kiss" | "kiss-beam" | "kiss-wink-heart" | "kiwi-bird" | "landmark"
    | "language" | "laptop" | "laptop-code" | "laptop-medical" | "laugh" | "laugh-beam" | "laugh-squint" | "laugh-wink" | "layer-group" | "leaf"
    | "lemon" | "less-than" | "less-than-equal" | "level-down-alt" | "level-up-alt" | "life-ring" | "lightbulb" | "link" | "lira-sign" | "list" | "list-alt"
    | "list-ol" | "list-ul" | "location-arrow" | "lock" | "lock-open" | "long-arrow-alt-down" | "long-arrow-alt-left" | "long-arrow-alt-right" | "long-arrow-alt-up"
    | "low-vision" | "luggage-cart" | "magic" | "magnet" | "mail-bulk" | "mail-forward" | "mail-reply" | "male" | "map" | "map-marked" | "map-marked-alt"
    | "map-marker" | "map-marker-alt" | "map-pin" | "map-signs" | "marker" | "mars" | "mars-double" | "mars-stroke" | "mars-stroke-h" | "mars-stroke-v"
    | "mask" | "medal" | "medkit" | "meh" | "meh-blank" | "meh-rolling-eyes" | "memory" | "menorah" | "mercury" | "meteor" | "microchip" | "microphone"
    | "microphone-alt" | "microphone-alt-slash" | "microphone-slash" | "microscope" | "minus" | "minus-circle" | "minus-square" | "mitten"
    | "mobile" | "mobile-alt" | "money-bill" | "money-bill-alt" | "money-bill-wave" | "money-bill-wave-alt" | "money-check" | "money-check-alt"
    | "monument" | "moon" | "mortar-pestle" | "mosque" | "motorcycle" | "mountain" | "mouse" | "mouse-pointer" | "mug-hot" | "music" | "network-wired"
    | "neuter" | "newspaper" | "not-equal" | "notes-medical" | "object-group" | "object-ungroup" | "oil-can" | "om" | "otter" | "outdent" | "pager"
    | "paint-brush" | "paint-roller" | "palette" | "pallet" | "paper-plane" | "paperclip" | "parachute-box" | "paragraph" | "parking" | "passport"
    | "pastafarianism" | "paste" | "pause" | "pause-circle" | "paw" | "peace" | "pen" | "pen-alt" | "pen-fancy" | "pen-nib" | "pen-square" | "pencil-alt"
    | "pencil-ruler" | "pencil-square-o" | "people-carry" | "pepper-hot" | "percent" | "percentage" | "person-booth" | "phone" | "phone-alt" | "phone-slash" | "phone-square"
    | "phone-square-alt" | "phone-volume" | "photo-video" | "piggy-bank" | "pills" | "pizza-slice" | "place-of-worship" | "plane" | "plane-arrival"
    | "plane-departure" | "play" | "play-circle" | "plug" | "plus" | "plus-circle" | "plus-square" | "podcast" | "poll" | "poll-h" | "poo" | "poo-storm"
    | "poop" | "portrait" | "pound-sign" | "power-off" | "pray" | "praying-hands" | "prescription" | "prescription-bottle" | "prescription-bottle-alt"
    | "print" | "procedures" | "project-diagram" | "puzzle-piece" | "qrcode" | "question" | "question-circle" | "quidditch" | "quote-left"
    | "quote-right" | "quran" | "radiation" | "radiation-alt" | "rainbow" | "random" | "receipt" | "record-vinyl" | "recycle" | "redo" | "refresh"
    | "redo-alt" | "registered" | "remove-format" | "reply" | "reply-all" | "republican" | "restroom" | "retweet" | "ribbon" | "ring" | "road" | "robot" | "rocket"
    | "route" | "rss" | "rss-square" | "ruble-sign" | "ruler" | "ruler-combined" | "ruler-horizontal" | "ruler-vertical" | "running" | "rupee-sign"
    | "sad-cry" | "sad-tear" | "satellite" | "satellite-dish" | "save" | "school" | "screwdriver" | "scroll" | "sd-card" | "search" | "search-dollar"
    | "search-location" | "search-minus" | "search-plus" | "seedling" | "server" | "shapes" | "share" | "share-alt" | "share-alt-square"
    | "share-square" | "shekel-sign" | "shield-alt" | "ship" | "shipping-fast" | "shoe-prints" | "shopping-bag" | "shopping-basket"
    | "shopping-cart" | "shower" | "shuttle-van" | "sign" | "sign-in-alt" | "sign-language" | "sign-out" | "sign-out-alt" | "signal" | "signature"
    | "sim-card" | "sitemap" | "skating" | "skiing" | "skiing-nordic" | "skull" | "skull-crossbones" | "slash" | "sleigh" | "sliders-h" | "smile"
    | "smile-beam" | "smile-wink" | "smog" | "smoking" | "smoking-ban" | "sms" | "snowboarding" | "snowflake" | "snowman" | "snowplow" | "socks" | "solar-panel"
    | "sort" | "sort-alpha-down" | "sort-alpha-down-alt" | "sort-alpha-up" | "sort-alpha-up-alt" | "sort-amount-down" | "sort-amount-down-alt"
    | "sort-amount-up" | "sort-amount-up-alt" | "sort-down" | "sort-numeric-down" | "sort-numeric-down-alt" | "sort-numeric-up"
    | "sort-numeric-up-alt" | "sort-up" | "spa" | "space-shuttle" | "spell-check" | "spider" | "spinner" | "splotch" | "spray-can" | "square"
    | "square-full" | "square-root-alt" | "stamp" | "star" | "star-and-crescent" | "star-half" | "star-half-alt" | "star-o" | "star-of-david" | "star-of-life"
    | "step-backward" | "step-forward" | "stethoscope" | "sticky-note" | "stop" | "stop-circle" | "stopwatch" | "store" | "store-alt" | "stream"
    | "street-view" | "strikethrough" | "stroopwafel" | "subscript" | "subway" | "suitcase" | "suitcase-rolling" | "sun" | "superscript" | "surprise"
    | "swatchbook" | "swimmer" | "swimming-pool" | "synagogue" | "sync" | "sync-alt" | "syringe" | "table" | "table-tennis" | "tablet" | "tablet-alt"
    | "tablets" | "tachometer-alt" | "tag" | "tags" | "tape" | "tasks" | "taxi" | "teeth" | "teeth-open" | "temperature-high" | "temperature-low"
    | "tenge" | "terminal" | "text-height" | "text-width" | "th" | "th-large" | "th-list" | "theater-masks" | "thermometer" | "thermometer-empty"
    | "thermometer-full" | "thermometer-half" | "thermometer-quarter" | "thermometer-three-quarters" | "thumbs-down" | "thumbs-up"
    | "thumbtack" | "ticket-alt" | "times" | "times-circle" | "tint" | "tint-slash" | "tired" | "toggle-off" | "toggle-on" | "toilet" | "toilet-paper"
    | "toolbox" | "tools" | "tooth" | "torah" | "torii-gate" | "tractor" | "trademark" | "traffic-light" | "train" | "tram" | "transgender" | "transgender-alt"
    | "trash" | "trash-alt" | "trash-o" | "trash-restore" | "trash-restore-alt" | "tree" | "trophy" | "truck" | "truck-loading" | "truck-monster"
    | "truck-moving" | "truck-pickup" | "tshirt" | "tty" | "tv" | "umbrella" | "umbrella-beach" | "underline" | "undo" | "undo-alt" | "universal-access"
    | "university" | "unlink" | "unlock" | "unlock-alt" | "upload" | "user" | "user-alt" | "user-alt-slash" | "user-astronaut" | "user-check"
    | "user-circle" | "user-clock" | "user-cog" | "user-edit" | "user-friends" | "user-graduate" | "user-injured" | "user-lock" | "user-md"
    | "user-minus" | "user-ninja" | "user-nurse" | "user-plus" | "user-secret" | "user-shield" | "user-slash" | "user-tag" | "user-tie" | "user-times"
    | "users" | "users-cog" | "utensil-spoon" | "utensils" | "vector-square" | "venus" | "venus-double" | "venus-mars" | "vial" | "vials" | "video"
    | "video-slash" | "vihara" | "voicemail" | "volleyball-ball" | "volume-down" | "volume-mute" | "volume-off" | "volume-up" | "vote-yea" | "vr-cardboard"
    | "walking" | "wallet" | "warehouse" | "water" | "wave-square" | "weight" | "weight-hanging" | "wheelchair" | "wifi" | "wind" | "window-close"
    | "window-maximize" | "window-minimize" | "window-restore" | "wine-bottle" | "wine-glass" | "wine-glass-alt" | "won-sign" | "wrench"
    | "x-ray" | "yen-sign" | "yin-yang";

/**
 * Union of Font Awesome Brands icon keys (without the `fa-` prefix).
 * Used by {@link fabIcon} and {@link KnownIconClass} for brand icons such as `"github"`, `"twitter"`, etc.
 */
export type fabIconKey =
    "500px" | "accessible-icon" | "accusoft" | "acquisitions-incorporated" | "adn" | "adobe" | "adversal" | "affiliatetheme" | "airbnb" | "algolia" | "alipay"
    | "amazon" | "amazon-pay" | "amilia" | "android" | "angellist" | "angrycreative" | "angular" | "app-store" | "app-store-ios" | "apper" | "apple"
    | "apple-pay" | "artstation" | "asymmetrik" | "atlassian" | "audible" | "autoprefixer" | "avianex" | "aviato" | "aws" | "bandcamp" | "battle-net"
    | "behance" | "behance-square" | "bimobject" | "bitbucket" | "bitcoin" | "bity" | "black-tie" | "blackberry" | "blogger" | "blogger-b" | "bluetooth"
    | "bluetooth-b" | "bootstrap" | "btc" | "buffer" | "buromobelexperte" | "buy-n-large" | "buysellads" | "canadian-maple-leaf" | "cc-amazon-pay"
    | "cc-amex" | "cc-apple-pay" | "cc-diners-club" | "cc-discover" | "cc-jcb" | "cc-mastercard" | "cc-paypal" | "cc-stripe" | "cc-visa"
    | "centercode" | "centos" | "chrome" | "chromecast" | "cloudscale" | "cloudsmith" | "cloudversify" | "codepen" | "codiepie" | "confluence" | "connectdevelop"
    | "contao" | "cotton-bureau" | "cpanel" | "creative-commons" | "creative-commons-by" | "creative-commons-nc" | "creative-commons-nc-eu"
    | "creative-commons-nc-jp" | "creative-commons-nd" | "creative-commons-pd" | "creative-commons-pd-alt" | "creative-commons-remix"
    | "creative-commons-sa" | "creative-commons-sampling" | "creative-commons-sampling-plus" | "creative-commons-share"
    | "creative-commons-zero" | "critical-role" | "css3" | "css3-alt" | "cuttlefish" | "d-and-d" | "d-and-d-beyond" | "dashcube"
    | "delicious" | "deploydog" | "deskpro" | "dev" | "deviantart" | "dhl" | "diaspora" | "digg" | "digital-ocean" | "discord" | "discourse" | "dochub"
    | "docker" | "draft2digital" | "dribbble" | "dribbble-square" | "dropbox" | "drupal" | "dyalog" | "earlybirds" | "ebay" | "edge" | "elementor" | "ello"
    | "ember" | "empire" | "envira" | "erlang" | "ethereum" | "etsy" | "evernote" | "expeditedssl" | "facebook" | "facebook-f" | "facebook-messenger" | "facebook-square"
    | "fantasy-flight-games" | "fedex" | "fedora" | "figma" | "firefox" | "first-order" | "first-order-alt" | "firstdraft" | "flickr"
    | "flipboard" | "fly" | "font-awesome" | "font-awesome-alt" | "font-awesome-flag" | "fonticons" | "fonticons-fi" | "fort-awesome" | "fort-awesome-alt"
    | "forumbee" | "foursquare" | "free-code-camp" | "freebsd" | "fulcrum" | "galactic-republic" | "galactic-senate" | "get-pocket"
    | "gg" | "gg-circle" | "git" | "git-alt" | "git-square" | "github" | "github-alt" | "github-square" | "gitkraken" | "gitlab" | "gitter" | "glide"
    | "glide-g" | "gofore" | "goodreads" | "goodreads-g" | "google" | "google-drive" | "google-play" | "google-plus" | "google-plus-g" | "google-plus-square"
    | "google-wallet" | "gratipay" | "grav" | "gripfire" | "grunt" | "gulp" | "hacker-news" | "hacker-news-square" | "hackerrank" | "hips"
    | "hire-a-helper" | "hooli" | "hornbill" | "hotjar" | "houzz" | "html5" | "hubspot" | "imdb" | "instagram" | "intercom" | "internet-explorer" | "invision"
    | "ioxhost" | "itch-io" | "itunes" | "itunes-note" | "java" | "jedi-order" | "jenkins" | "jira" | "joget" | "joomla" | "js" | "js-square" | "jsfiddle"
    | "kaggle" | "keybase" | "keycdn" | "kickstarter" | "kickstarter-k" | "korvue" | "laravel" | "lastfm" | "lastfm-square" | "leanpub" | "less" | "line"
    | "linkedin" | "linkedin-in" | "linode" | "linux" | "lyft" | "magento" | "mailchimp" | "mandalorian" | "markdown" | "mastodon" | "maxcdn" | "mdb" | "medapps"
    | "medium" | "medium-m" | "medrt" | "meetup" | "megaport" | "mendeley" | "microsoft" | "mix" | "mixcloud" | "mizuni" | "modx" | "monero" | "napster" | "neos"
    | "nimblr" | "node" | "node-js" | "npm" | "ns8" | "nutritionix" | "odnoklassniki" | "odnoklassniki-square" | "old-republic" | "opencart" | "openid"
    | "opera" | "optin-monster" | "orcid" | "osi" | "page4" | "pagelines" | "palfed" | "patreon" | "paypal" | "penny-arcade" | "periscope" | "phabricator"
    | "phoenix-framework" | "phoenix-squadron" | "php" | "pied-piper" | "pied-piper-alt" | "pied-piper-hat" | "pied-piper-pp" | "pinterest"
    | "pinterest-p" | "pinterest-square" | "playstation" | "product-hunt" | "pushed" | "python" | "qq" | "quinscape" | "quora" | "r-project" | "raspberry-pi"
    | "ravelry" | "react" | "reacteurope" | "readme" | "rebel" | "red-river" | "reddit" | "reddit-alien" | "reddit-square" | "redhat" | "renren"
    | "replyd" | "researchgate" | "resolving" | "rev" | "rocketchat" | "rockrms" | "safari" | "salesforce" | "sass" | "schlix" | "scribd" | "searchengin"
    | "sellcast" | "sellsy" | "servicestack" | "shirtsinbulk" | "shopware" | "simplybuilt" | "sistrix" | "sith" | "sketch" | "skyatlas" | "skype"
    | "slack" | "slack-hash" | "slideshare" | "snapchat" | "snapchat-ghost" | "snapchat-square" | "soundcloud" | "sourcetree" | "speakap" | "speaker-deck"
    | "spotify" | "squarespace" | "stack-exchange" | "stack-overflow" | "stackpath" | "staylinked" | "steam" | "steam-square" | "steam-symbol"
    | "sticker-mule" | "strava" | "stripe" | "stripe-s" | "studiovinari" | "stumbleupon" | "stumbleupon-circle" | "superpowers" | "supple"
    | "suse" | "swift" | "symfony" | "teamspeak" | "telegram" | "telegram-plane" | "tencent-weibo" | "the-red-yeti" | "themeco" | "themeisle" | "think-peaks"
    | "trade-federation" | "trello" | "tripadvisor" | "tumblr" | "tumblr-square" | "twitch" | "twitter" | "twitter-square" | "typo3" | "uber"
    | "ubuntu" | "uikit" | "umbraco" | "uniregistry" | "untappd" | "ups" | "usb" | "usps" | "ussunnah" | "vaadin" | "viacoin" | "viadeo" | "viadeo-square" | "viber"
    | "vimeo" | "vimeo-square" | "vimeo-v" | "vine" | "vk" | "vnv" | "vuejs" | "waze" | "weebly" | "weibo" | "weixin" | "whatsapp" | "whatsapp-square" | "whmcs"
    | "wikipedia-w" | "windows" | "wix" | "wizards-of-the-coast" | "wolf-pack-battalion" | "wordpress" | "wordpress-simple" | "wpbeginner" | "wpexplorer"
    | "wpforms" | "wpressr" | "xbox" | "xing" | "xing-square" | "y-combinator" | "yahoo" | "yammer" | "yandex" | "yandex-international" | "yarn"
    | "yelp" | "yoast" | "youtube" | "youtube-square" | "zhihu";

/**
 * The icons the framework uses for the purposes shared between its widgets and pages, e.g. the buttons of the grids
 * and dialogs, see {@link commonIcons}. A package can add the icons of its own purposes by declaration merging:
 * ```ts
 * declare module "@serenity-is/corelib" {
 *     interface CommonIcons { pin: string; }
 * }
 * commonIcons.pin ??= faIcon("thumb-tack");
 * ```
 */
export interface CommonIcons {
    /** Adding a record or item, e.g. the new record button of a grid, see `CommonActionKeys.Add`. */
    add: string;
    /** The apply changes button of a dialog, see `CommonActionKeys.ApplyChanges`. */
    applyChanges: string;
    /** Clearing a value or filters, e.g. a clear filters button. */
    clear: string;
    /** A button that opens the menu of the actions of a card, or of something else that is not a row, e.g. a dialog. */
    cardActions: string;
    /** The clone button of a dialog, see `CommonActionKeys.Clone`. */
    clone: string;
    /** Closing something, e.g. the close button in the title bar of a dialog, or of a details pane. */
    close: string;
    /** What collapses an expanded section, e.g. a category of a property grid. */
    collapse: string;
    /** Opening the column picker of a grid, see `CommonActionKeys.ColumnPicker`. */
    columnPicker: string;
    /** Copying something, e.g. a text to the clipboard. */
    copy: string;
    /** Deleting a record or item, e.g. the delete button of a dialog, see `CommonActionKeys.Delete`. */
    delete: string;
    /** Downloading or exporting, e.g. a link that downloads a file. */
    download: string;
    /** The handle an item is dragged by, e.g. a column in the column picker. */
    dragHandle: string;
    /** Editing a record or item, e.g. the edit button of a row. */
    edit: string;
    /** Switching to edit mode, i.e. the edit button of a dialog in view mode, see `CommonActionKeys.Edit`. */
    editMode: string;
    /** Filtering, e.g. the edit filter button of a grid, see `CommonActionKeys.EditFilter`. */
    editFilter: string;
    /** What expands a collapsed section, e.g. a category of a property grid. */
    expand: string;
    /** A link that opens somewhere else, e.g. the record of an entry. */
    externalLink: string;
    /** The toggle of a grid that shows the deleted records, see `CommonActionKeys.IncludeDeleted`. */
    includeDeleted: string;
    /** A note that informs. */
    info: string;
    /** Translating, e.g. the translations of a localizable field. */
    localization: string;
    /** The maximize button in the title bar of a dialog. */
    maximize: string;
    /** The button of the actions menu of a toolbar, which has the buttons that are `inActionsMenu`. */
    moreActions: string;
    /** Going to the next page or step. */
    next: string;
    /** Going to the previous page or step, or back. */
    previous: string;
    /** Printing, or running a report. */
    print: string;
    /** Loading again, e.g. the refresh button of a grid, see `CommonActionKeys.Refresh`. */
    refresh: string;
    /** A button that opens the menu of the actions of a row, or of a record. */
    rowActions: string;
    /** Putting something back to its defaults, e.g. the columns in the column picker. */
    restoreDefaults: string;
    /** The restore button in the title bar of a maximized dialog. */
    restoreWindow: string;
    /** Saving, e.g. the save button of a page or of an edited row. */
    save: string;
    /** The save button of a dialog, see `CommonActionKeys.SaveAndClose`. */
    saveAndClose: string;
    /** Searching, e.g. in a search box, or when a search finds nothing. */
    search: string;
    /** Something that succeeded or is complete. */
    success: string;
    /** Undoing a change. */
    undo: string;
    /** Uploading or importing. */
    upload: string;
    /** A warning, e.g. in a cell whose formatter could not be loaded. */
    warning: string;
}

/**
 * The CSS classes of the icons the framework uses for the purposes shared between its widgets and pages. They are
 * read when something renders, so an application can replace an icon everywhere at once in its script
 * initialization, e.g. to use another icon set:
 * ```ts
 * commonIcons.refresh = "sv-refresh";
 * commonIcons.delete = faIcon("trash-o", "danger");
 * ```
 * The values have no color. A widget that colors an icon, e.g. the buttons of the grids and dialogs, adds its color
 * with {@link iconWithColor}, unless the value here has a color class (`text-*`) of its own, which is used then.
 * A grid or dialog can still set the `icon` of one of its buttons itself.
 */
export const commonIcons: CommonIcons = {
    add: faIcon("plus"),
    applyChanges: faIcon("clipboard-check"),
    clear: faIcon("times"),
    cardActions: faIcon("ellipsis-v"),
    clone: faIcon("clone"),
    close: faIcon("times"),
    collapse: faIcon("minus"),
    columnPicker: faIcon("th-list"),
    copy: faIcon("copy"),
    delete: faIcon("trash"),
    download: faIcon("download"),
    dragHandle: faIcon("braille"),
    edit: "fa fa-pencil",
    editMode: faIcon("edit"),
    editFilter: faIcon("filter"),
    expand: faIcon("plus"),
    externalLink: "fa fa-external-link",
    includeDeleted: faIcon("trash-restore"),
    info: faIcon("info-circle"),
    localization: faIcon("language"),
    maximize: faIcon("window-maximize"),
    moreActions: faIcon("ellipsis-h"),
    next: faIcon("chevron-right"),
    previous: faIcon("chevron-left"),
    print: faIcon("print"),
    refresh: faIcon("refresh"),
    restoreDefaults: faIcon("redo"),
    restoreWindow: faIcon("window-restore"),
    rowActions: faIcon("ellipsis-h"),
    save: faIcon("check"),
    saveAndClose: faIcon("check-circle"),
    search: faIcon("search"),
    success: faIcon("check"),
    undo: faIcon("undo"),
    upload: faIcon("upload"),
    warning: faIcon("exclamation-triangle")
};

/**
 * Adds a text color to an icon, unless the icon has a text color class (`text-*`) of its own. It is how the widgets
 * color the icons of {@link commonIcons}, so that an icon set there with a color keeps it.
 * @param icon - The classes of the icon, e.g. `commonIcons.add`.
 * @param color - The color to add.
 * @returns The classes with the color, e.g. `"fa fa-plus text-green"`.
 */
export function iconWithColor(icon: string, color: TextColor): string {
    return !icon || !color || /(^|\s)text-\S/.test(icon) ? icon : icon + " " + textColor(color);
}

/**
 * The CSS classes of the icons of the toolbar of the HTML content editor (`HtmlContentEditor` with Tiptap), which
 * are read when a toolbar is rendered, so an application can replace them in its script initialization.
 */
export const htmlEditorIcons = {
    undo: faIcon("undo") as string,
    redo: faIcon("redo") as string,
    bold: faIcon("bold") as string,
    italic: faIcon("italic") as string,
    strike: faIcon("strikethrough") as string,
    code: faIcon("code") as string,
    underline: faIcon("underline") as string,
    superscript: faIcon("superscript") as string,
    subscript: faIcon("subscript") as string,
    bulletList: faIcon("list-ul") as string,
    orderedList: faIcon("list-ol") as string,
    link: faIcon("link") as string,
    alignLeft: faIcon("align-left") as string,
    alignCenter: faIcon("align-center") as string,
    alignRight: faIcon("align-right") as string,
    alignJustify: faIcon("align-justify") as string
};
