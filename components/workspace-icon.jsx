import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Alert01Icon from "@hugeicons/core-free-icons/Alert01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import ClipboardCheckIcon from "@hugeicons/core-free-icons/ClipboardCheckIcon";
import DashboardSquare01Icon from "@hugeicons/core-free-icons/DashboardSquare01Icon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import Logout01Icon from "@hugeicons/core-free-icons/Logout01Icon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
import Package01Icon from "@hugeicons/core-free-icons/Package01Icon";
import Refresh01Icon from "@hugeicons/core-free-icons/Refresh01Icon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import ViewOffIcon from "@hugeicons/core-free-icons/ViewOffIcon";
import { createElement } from "react";

const icons = {
  add: Add01Icon,
  alert: Alert01Icon,
  arrowDown: ArrowDown01Icon,
  arrowLeft: ArrowLeft01Icon,
  arrowRight: ArrowRight01Icon,
  calendar: Calendar01Icon,
  clipboard: ClipboardCheckIcon,
  close: Cancel01Icon,
  dashboard: DashboardSquare01Icon,
  lock: LockKeyIcon,
  logout: Logout01Icon,
  mail: Mail01Icon,
  material: Package01Icon,
  menu: Menu01Icon,
  refresh: Refresh01Icon,
  search: Search01Icon,
  view: ViewIcon,
  viewOff: ViewOffIcon,
};

export function WorkspaceIcon({ name, className = "size-4 shrink-0" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" focusable="false">
      {icons[name].map(([tag, attributes]) => createElement(tag, attributes))}
    </svg>
  );
}
