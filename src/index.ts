import { registerRoot } from "remotion";
import { APP_LOCALE } from "./localization";
import { RemotionRoot } from "./Root";

document.documentElement.lang = APP_LOCALE;

registerRoot(RemotionRoot);
