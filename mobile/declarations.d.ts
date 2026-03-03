declare module "expo-blur";

declare module "react-test-renderer" {
  const ReactTestRenderer: any;
  export default ReactTestRenderer;
  export function act(callback: (...args: any[]) => any): any;
}
