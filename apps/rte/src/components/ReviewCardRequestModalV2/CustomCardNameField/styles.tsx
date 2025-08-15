import styled from "styled-components";

export const Description = styled.span`
  color: #6c7580;
  font-size: 0.75rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.25rem;
`;

export const Row = styled.div`
  display: flex;
  gap: 0.75rem;
`;

export const RowItem = styled.div`
  flex: 1;

  .ant-form-item-children,
  .ant-form-item-children > span {
    display: inline-block;
    width: 100%;
  }
`;
