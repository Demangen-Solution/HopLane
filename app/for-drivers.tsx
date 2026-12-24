import { Redirect } from "expo-router";
// The website pages exist only on the web; the installed app opens the planner.
export default function WebsiteOnly() {
  return <Redirect href="/" />;
}
