import styled, { css } from "styled-components";
import media from "styled-media-query";

import { Actions, Row, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import PageTitle from "../../components/PageTitle";
import { totalHeight } from "../../components/TopNav";
import { containedPageContent } from "../../templates/InsetPageTemplate";

const formWidth = css`
  width: 65%;
`;

export const RowStyled = styled(Row)`
  max-width: 31.25rem !important;
  margin-bottom: 1.25rem;
  ${({ decorator }) => decorator ?? ""};
`;

export const ActionsWrapper = styled.div`
  ${media.lessThan("medium")`
    position: fixed;
    bottom: 0;
    right: 0;
    background: ${Colors.white};
    padding: 1.5rem 3%;
    border-top: 1px solid ${Colors.lunar_gray};
    width: 100%;
  `};
`;

export const ActionsStyled = styled(Actions)`
  ${media.lessThan("medium")`
    position: relative;
    float: right;
  `};
`;

export const PageTitleStyled = styled(PageTitle)`
  position: sticky;
  ${formWidth};
  top: 0;
  z-index: 1060;
  background-color: ${Colors.white};
  padding-top: 2.25em;
  padding-bottom: 1rem;
  margin-bottom: 0;

  #go-back-btn {
    background-color: ${Colors.white};
    margin-top: 0;
  }

  & > div {
    align-items: center !important;
  }
`;

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: auto;
  height: ${totalHeight};
`;

export const SkeletonStyled = styled(Skeleton)`
  ${formWidth};
`;

export const DynamicFormWrapper = styled.div`
  ${formWidth};

  [decorator="disabledColor"] {
    h4,
    div {
      color: #b2b2b2 !important;
    }
  }

  & .section-header {
    i {
      color: ${Colors.placeholder_gray};
    }
  }

  & .section-details__field {
    .ant-input,
    .ant-select-selection,
    .ant-input-number {
      border-radius: 0.25rem;
    }

    .ant-select-selection__choice {
      border-radius: 6.25rem;
      border: none;
      color: ${Colors.classic_blue};
      font-size: 0.75rem;
      font-weight: 600;
      height: 1.5rem !important;
      line-height: 1.5rem !important;
      margin-top: 0.375rem !important;

      .ant-select-selection__choice__remove {
        color: ${Colors.classic_blue};
        line-height: 1.625rem;
      }
    }

    .ant-form-item-label label {
      font-weight: 550;
    }

    .ant-form-item-required::after {
      font-size: 0.75rem;
      margin-left: 0;
    }

    .ant-select-disabled .ant-select-selection {
      color: ${Colors.dark_gray};
      background-color: ${Colors.bg_gray};
    }

    .center-form-item-disabled label,
    .ant-select-disabled .ant-select-selection__placeholder,
    .ant-checkbox-wrapper-disabled span {
      opacity: 1;
      color: ${Colors.dark_gray};
    }
  }

  & .section {
    background: ${Colors.bg_gray};
    width: 100%;
    border-radius: 0.5rem;
    border: 1px solid ${Colors.lunar_gray};
    padding: 1.5rem 2.625rem 1.5rem 1.5rem;

    .section-details li .ant-form-item {
      padding-bottom: 0 !important;
    }

    .section-details li:last-child > .ant-form-item {
      margin-bottom: 0 !important;
    }

    .section-details li:not(:first-child) .section .section-header {
      margin-top: 1rem;
    }

    .section-header {
      margin-bottom: 0.75rem;
    }

    .section {
      padding: 0;
      margin: 0;
      border: none;
      border-radius: unset;

      .section-header {
        h4 {
          font-size: 1rem;
          font-weight: 600;
        }
      }
    }
  }
`;

export const OldSkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

export const OldContainer = styled.div`
  ${containedPageContent};
`;

export const OldDynamicFormWrapper = styled.div`
  & .section-header {
    margin-bottom: 1.25rem;
  }

  & .section-details {
    margin: 0 !important;
  }

  & .section-details__field {
    margin-bottom: 0.5rem !important;
  }
`;
