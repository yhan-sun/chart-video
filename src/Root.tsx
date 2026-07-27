import "./index.css";
import { MyComposition } from "./Composition";
import { MusicPlayerComposition } from "./MusicPlayer";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <MusicPlayerComposition />
    </>
  );
};
