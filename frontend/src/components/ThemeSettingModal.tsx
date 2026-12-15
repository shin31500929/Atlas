import { RadioButton } from "react-native-paper";
import ModalComponent from "./Modal";
import { THEME_MODES } from "../theme/theme";
import { useThemeMode } from "../theme/ThemeContext";

type Props = {
  visible: boolean;
  onDismiss: () => void;
};

/** テーマ（端末に合わせる / ライト / ダーク）を選ぶモーダル */
const ThemeSettingModal = ({ visible, onDismiss }: Props) => {
  const { mode, setMode } = useThemeMode();

  return (
    <ModalComponent
      visible={visible}
      onDismiss={onDismiss}
      title="テーマ"
      message="アプリの見た目を選べます。"
      showCloseButton
    >
      <RadioButton.Group
        value={mode}
        onValueChange={(value) => setMode(value as typeof mode)}
      >
        {THEME_MODES.map((option) => (
          <RadioButton.Item
            key={option.value}
            label={option.label}
            value={option.value}
            mode="android"
            position="leading"
            labelStyle={{ textAlign: "left" }}
          />
        ))}
      </RadioButton.Group>
    </ModalComponent>
  );
};

export default ThemeSettingModal;
