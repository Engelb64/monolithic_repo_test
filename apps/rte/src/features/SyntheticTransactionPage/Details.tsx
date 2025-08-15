import { useCallback, useRef, useState, type FormEvent } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import gql from "graphql-tag";
import { useApolloClient } from "react-apollo";
import styled from "styled-components";

import { Button, Card, Form, Heading, InputCurrencyNumber } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../components/DataSelector";
import { GET_CARDHOLDERS, GET_MERCHANTS } from "../../services/graphql/queries";
import { createMerchant } from "../../services/rest/api";
import { AddNewButton, type Options } from "./AddNewbutton";
import { CustomMenuRenderer, doesUserHaveActiveCard } from "./CustomMenuRenderer";
import type { CustomMenuRendererItems, FormValues, Merchant } from "./types";

const customMenuRenderer = {
  Renderer: CustomMenuRenderer,
  isDisabled: (opt: CustomMenuRendererItems) => !doesUserHaveActiveCard(opt),
};

const AmountWrapper = styled.div`
  width: 150px;
`;

const DetailsCard = styled(Card)`
  background-color: ${Colors.bg_gray};
  border-radius: 0.5rem;
  border-color: ${Colors.lunar_gray};
  margin-bottom: 1rem;
`;

const Text = styled.p`
  color: ${Colors.monumental};
  font-size: 1rem;
  line-height: 1;
  margin-bottom: 0;
  font-weight: 350;
`;

const MAX_AMOUNT = 10000000;
const MIN_AMOUNT = MAX_AMOUNT * -1;

const FormFields = styled.div`
  margin-top: 1rem;
  width: 300px;
`;

type DetailsProps = {
  form: WrappedFormUtils;
  onSubmit: (values: FormValues) => void;
  amount?: number;
  cardHolder?: string;
  loading?: boolean;
  merchant?: Merchant;
};

const Details = ({ loading, form, onSubmit, cardHolder, merchant, amount }: DetailsProps) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const cache = useApolloClient();

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    form.validateFieldsAndScroll((err: Error, values: FormValues) => {
      if (err) return;
      onSubmit({
        ...values,
        merchant: typeof values.merchant === "string" ? values.merchant : values.merchant.ID,
      });
    });
  };

  const formRef = useRef(form);
  formRef.current = form;

  const handleNewMerchantClick = useCallback(
    async (newMerchantName: string) => {
      try {
        setIsUpdating(true);
        formRef.current.setFieldsValue({
          merchant: newMerchantName,
        });
        const response = await createMerchant({ merchantName: newMerchantName });
        const newMerchantObject = { ID: response, name: newMerchantName };

        formRef.current.setFieldsValue({
          merchant: newMerchantObject,
        });

        cache.writeFragment({
          id: `Merchant:${response}:`,
          fragment: gql`
            fragment merchant on Merchant {
              ID
              name
            }
          `,
          data: newMerchantObject,
        });
      } catch {
        // ignore
      } finally {
        setIsUpdating(false);
      }
    },
    [cache],
  );

  return (
    <Form onSubmit={handleSubmit}>
      <DetailsCard>
        <Heading as="h3">Transaction Details</Heading>
        <Text>Generate sample expenses for testing purposes in Center&apos;s demo environment</Text>
        <FormFields>
          <Form.Field
            as={DataSelector}
            options={{
              id: "cardHolder",
              initialValue: cardHolder,
              rules: [{ required: true, message: "Required Field" }],
            }}
            item={{ label: "Cardholder", form }}
            element={{
              placeholder: "Select cardholder",
              query: GET_CARDHOLDERS,
              serverSearchKey: "prefix",
              autoFocus: true,
              optionValue: "fullName",
              customMenuRenderer,
              queryDataField: "users",
            }}
          />
          <Form.Field
            as={DataSelector}
            options={{
              id: "merchant",
              initialValue: merchant,
              rules: [{ required: true, message: "Required Field" }],
            }}
            item={{ label: "Merchant", form }}
            element={{
              placeholder: "Select merchant",
              query: GET_MERCHANTS,
              addNewButton: (searchValue: string, options: Options) => (
                <AddNewButton
                  onClick={handleNewMerchantClick}
                  searchValue={searchValue}
                  options={options}
                />
              ),
              queryDataField: "merchants",
              serverSearchKey: "prefix",
              loading: isUpdating,
            }}
          />
          <AmountWrapper>
            <Form.Field
              as={InputCurrencyNumber}
              options={{
                id: "amount",
                initialValue: amount,
                rules: [
                  {
                    validator: (_: unknown, val: number, cb: (args?: string) => void) => {
                      if (val < MIN_AMOUNT || val > MAX_AMOUNT) {
                        cb("Amount is invalid");
                      }
                      cb();
                    },
                  },
                ],
              }}
              item={{
                label: "Amount",
                form,
              }}
              element={{
                name: "amount",
                size: "large",
                placeholder: "$0.00",
              }}
            />
          </AmountWrapper>
        </FormFields>
      </DetailsCard>
      <Button type="primary" loading={loading} htmlType="submit">
        Go to checkout
      </Button>
    </Form>
  );
};

export default Form.create<DetailsProps>()(Details);
