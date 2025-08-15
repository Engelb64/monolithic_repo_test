import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

export const Value = styled.div`
  position: relative;
`;

export const FullPurpose = styled.div`
  color: #001c3d;
  font-size: 1rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.5rem;
`;

export const ShortPurpose = styled.div`
  color: #001c3d;
  font-size: 1rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.5rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: normal;
`;

export const SeeMoreButton = styled.button`
  color: ${Colors.dark_gray};
  font-size: 1rem;
  font-style: normal;
  font-weight: 350;
  line-height: 1.5rem;
  background-color: transparent;
  border-color: transparent;
  cursor: pointer;
  padding: 0;
  margin: 0;
  border: 0;
`;

export const SeeMoreContainer = styled.div`
  display: flex;
  gap: 0.25rem;
  position: absolute;
  bottom: 0;
  right: 0;
  background: ${Colors.white};
`;
