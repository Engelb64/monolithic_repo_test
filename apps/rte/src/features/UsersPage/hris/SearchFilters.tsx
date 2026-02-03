import { useCallback, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import styled from "styled-components";

import { Button, Checkbox, Form, Heading, Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import SearchBox from "../../../components/SearchBox";
import type { Employee } from "../../../services/rest/hris";
import { SimpleBarStyled } from "./styles";

const HeadingStyled = styled(Heading)`
  padding-bottom: 0.5rem;
  color: ${Colors.monumental};
  font-weight: 400;
`;

const SearchBoxStyled = styled(SearchBox)`
  .ant-input {
    border-radius: 6.25rem;
  }
`;
const Items = styled.div`
  overflow: auto;
`;

const StyledCheckbox = styled(Checkbox)`
  display: flex;
  align-items: center;

  .ant-checkbox {
    margin-top: 0.25rem;
  }
`;

const ActionsStyled = styled(Inline)`
  border-top: 1px solid ${Colors.fog_gray};
  padding-top: 0.75rem;
  margin-top: 0.75rem;
`;

const FormStyled = styled(Form)`
  height: 500px;
  width: 300px;
  max-width: 400px;
  display: grid;
  grid-template-rows: auto auto auto minmax(auto, 1fr) auto;

  .ant-form-item-label {
    label {
      font-weight: 700;
    }
  }

  .ant-form-item {
    margin-bottom: 0;
  }
`;

export type Group = Omit<Record<keyof NonNullable<Employee["groups"]>[number], string>, "type">;

type SearchFiltersProps = {
  employees: Employee[];
  form: WrappedFormUtils;
  setFilterGroups: (groups: Set<string>) => void;
  setIsFilterOpen: (isOpen: boolean) => void;
};
export const SearchFilters = ({
  form,
  employees,
  setIsFilterOpen,
  setFilterGroups,
}: SearchFiltersProps) => {
  const [searchWord, setSearchWord] = useState<string | null>(null);
  const groups = useMemo(
    () =>
      employees.reduce(
        (acc, emp) => {
          if (!emp.groups) return acc;
          emp.groups.forEach((group) => {
            if (group?.id && group.name) {
              acc[group.id] = group as Group;
            }
          });
          return acc;
        },
        {} as Record<string, Group>,
      ),
    [employees],
  );

  const handleSubmit = useCallback(() => {
    form.validateFields((err, values: Record<string, boolean | undefined>) => {
      if (err) {
        return;
      }
      const filtered = Object.entries(values).reduce((acc, [key, value]) => {
        if (!value) return acc;
        acc.push(key);
        return acc;
      }, [] as string[]);
      const newFilter = new Set(filtered);
      newFilter.delete("groups");
      setFilterGroups(newFilter);
      setIsFilterOpen(false);
    });
  }, [form, setFilterGroups, setIsFilterOpen]);

  const handleSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setSearchWord(e.target.value.trim());
  }, []);

  const handleFormSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      handleSubmit();
    },
    [handleSubmit],
  );

  const filteredGroups = useMemo(
    () =>
      Object.values(groups).filter(
        (group) => !searchWord || group.name.toLowerCase().startsWith(searchWord.toLowerCase()),
      ),
    [groups, searchWord],
  );

  const allSelected =
    Object.values(form.getFieldsValue(filteredGroups.map(({ id }) => id))).filter(Boolean)
      .length === Object.keys(filteredGroups).length;

  const handleSelectAll = useCallback(() => {
    const fields = filteredGroups.reduce((acc: Record<string, boolean>, { id }) => {
      acc[id] = !allSelected;
      return acc;
    }, {});
    form.setFieldsValue(fields);
  }, [filteredGroups, form, allSelected]);

  const handleClear = useCallback(() => {
    form.resetFields(Object.keys(groups));
    setIsFilterOpen(false);
    setSearchWord(null);
    handleSubmit();
  }, [handleSubmit, form, groups, setIsFilterOpen]);

  return (
    <FormStyled onSubmit={handleFormSubmit}>
      <Form.Field
        as={SearchBoxStyled}
        options={{
          id: "groups",
        }}
        item={{
          form,
        }}
        element={{
          size: "large",
          allowClear: true,
          placeholder: "Search filters",
          onChange: handleSearch,
        }}
      />
      <StyledCheckbox checked={allSelected} onChange={handleSelectAll} aria-label="Select all">
        Select All
      </StyledCheckbox>
      <HeadingStyled as="h6">Teams</HeadingStyled>
      <SimpleBarStyled>
        <Items>
          {filteredGroups.map((group) => (
            <Form.Field
              key={group.id}
              as={StyledCheckbox}
              options={{ id: group.id, valuePropName: "checked" }}
              item={{ form }}
              element={{
                children: group.name,
                "aria-label": `Select: ${group.name}`,
              }}
            />
          ))}
        </Items>
      </SimpleBarStyled>
      <ActionsStyled
        left={
          <Button onClick={handleClear} size="large" type="quaternary">
            Clear
          </Button>
        }
        right={
          <Button type="primary" size="large" onClick={handleSubmit}>
            Apply
          </Button>
        }
      />
    </FormStyled>
  );
};
