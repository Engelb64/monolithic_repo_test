import type { Cardholder, CardType } from "../../../common/types";
import type { PageMode, RefetchCard } from "../types";

export type TitleProps = {
  card: CardType;
  cardholder: Cardholder;
  mode: PageMode;
  refetchCard: RefetchCard;
};

export type ModalType =
  | "activate"
  | "lock"
  | "unlock"
  | "replace"
  | "close"
  | "adjust-limit"
  | "edit-card";

export type ModalsContainerProps = {
  activeModal: ModalType | null;
  card: CardType;
  cardholder: Cardholder;
  onCancel: () => void;
  onOk: () => void;
  isUserDetailsPage?: boolean;
};

export type LockModalProps = {
  card: CardType;
  onCancel: () => void;
  onOk: () => void;
};

export type UnlockModalProps = {
  card: CardType;
  onCancel: () => void;
  onOk: () => void;
};

export type ReplacePhysicalModalProps = {
  card: CardType;
  cardholder: Cardholder;
  onCancel: () => void;
  onOk: () => void;
};

export type ReplacePhysicalModalStepType = "prompt" | "review" | "success";

export type ReplacePhysicalModalStep = {
  description: string;
  okText: string;
  showCancelButton: boolean;
  title: string;
  type: ReplacePhysicalModalStepType;
};

export type ReplaceVirtualModalStepType = "prompt" | "success";

export type ReplaceVirtualModalStep = {
  description: string;
  okText: string;
  showCancelButton: boolean;
  title: string;
  type: ReplaceVirtualModalStepType;
};

export type ReplaceVirtualModalProps = {
  card: CardType;
  cardholder: Cardholder;
  onCancel: () => void;
  onOk: () => void;
};

export type IssueReplacementCardResponse = {
  issueReplacementCardRaw: {
    cardID: string;
  };
};

export type ReplaceButtonProps = {
  card: CardType;
  onShowModal: (modal: ModalType) => void;
};
