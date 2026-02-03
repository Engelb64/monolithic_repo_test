// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

/*
Record ID 3009
All codes were taken from "Comdata - AC Data AC18/AC29  AC19/30  AC24/31   AC41"
excel sheet, last updated 10/07/2019
All attributes were taken from 'ACxRecordDescriptors.json'
*/

export type IACxHotel3Record = {
  LodgingTotalTaxAmountLodgingTotalTaxAmount: number;
  LodgingTotalTaxAmountLodgingTotalTaxAmountSign: string;
  TotalTaxCollectedIndicator: string;
  CarrierCode: string;
  FlightNumber: string;
  TotalCharges: number;
  TotalChargesSign: string;
  TotalNonRoomCharges: number;
  TotalNonRoomChargesSign: string;
  TotalAmountChargedOnCreditCard: number;
  TotalAmtChargedOnCreditCardSign: string;
  RoomServiceCharges: number;
  RoomServiceChargesSign: string;
  LoungeBarCharges: number;
  LoungeBarChargesSign: string;
  TransportationCharges: number;
  TransportationChargesSign: string;
  GratuityCharges: number;
  GratuityChargesSign: string;
  ConferenceRoomCharges: number;
  ConferenceRoomChargesSign: string;
  AudioVisualCharges: number;
  AudioVisualChargesSign: string;
  BanquetCharges: number;
  BanquetChargesSign: string;
  InternetAccessCharges: number;
  InternetAccessChargesSign: string;
  EarlyDepartureCharges: number;
  EarlyDepartureChargesSign: string;
  GuestName: string;
  GuestNumber: string;
  CustomerVatNumber: string;
  Filler: string;
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
