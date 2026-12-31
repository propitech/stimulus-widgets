# frozen_string_literal: true

require "simple_form"
require_relative "wrapper_mount"

# The inputs live in SimpleForm's own lookup namespace so `f.input :x, as: :…`
# resolves them with any builder — plain `simple_form_for` or an app's custom
# `SimpleForm::FormBuilder` subclass — without per-app `map_type` wiring.
#
#   f.input :starts_on, as: :datepicker
#   f.input :opens_at,  as: :timepicker
#   f.input :studio_id, as: :stimulus_select, collection: Studio.all
#
# Each input emits the PRO-992 wrapper/target contract, and the time picker also
# writes a saved time as the picker reads it. Stimulus value options go in
# `wrapper_html:`, because the controller reads them from the wrapper; classes
# and other attributes of the field go in `input_html:`. Both are preserved by
# deep_merge:
#
#   f.input :opens_at, as: :timepicker,
#           wrapper_html: {data: {timepicker_increment_value: 15}}
module SimpleForm
  module Inputs
    # flatpickr calendar over a text input. data-controller="datepicker".
    class DatepickerInput < StringInput
      include ::StimulusWidgets::SimpleForm::WrapperMount

      private

      def widget_identifier
        "datepicker"
      end
    end

    # flatpickr time popup over a text input. data-controller="timepicker".
    class TimepickerInput < StringInput
      include ::StimulusWidgets::SimpleForm::WrapperMount

      FORMAT_ATTRIBUTE = "data-timepicker-date-format-value"

      def input(wrapper_options = nil)
        time = saved_time
        input_html_options[:value] = time if time
        super
      end

      private

      def widget_identifier
        "timepicker"
      end

      # The record's time in the picker's default format. Rails would write it
      # with a date in front, which the picker reads as another time. nil leaves
      # the field to Rails: the caller passed a `value`, the wrapper sets its own
      # format, or the field would not show a time.
      def saved_time
        # A form with no record has no object that answers for the attribute.
        return unless object.respond_to?(attribute_name)
        return if caller_value? || own_format?
        return unless time?(shown_value)

        # The cast attribute has the record's time zone; an assigned time may not.
        time = object.public_send(attribute_name)
        time.strftime("%H:%M") if time?(time)
      end

      # What a Rails text field shows: what the user gave, else the attribute.
      # Same rule as ActionView::Helpers::Tags::Base#value_before_type_cast,
      # which is private.
      def shown_value
        given = "#{attribute_name}_before_type_cast"
        from_user = "#{attribute_name}_came_from_user?"
        typed = !object.respond_to?(from_user) || object.public_send(from_user)

        object.public_send(typed && object.respond_to?(given) ? given : attribute_name)
      end

      def time?(value)
        value.respond_to?(:hour) && value.respond_to?(:strftime)
      end

      # A `value` of nil counts, as it does in Rails.
      def caller_value?
        input_html_options.key?(:value) || input_html_options.key?("value")
      end

      def own_format?
        wrapper_attributes.any? { |name, value| name == FORMAT_ATTRIBUTE && !value.nil? }
      end

      # The wrapper's attributes by the names Rails renders them under.
      def wrapper_attributes
        options[:wrapper_html].to_h.flat_map do |key, value|
          next [[key.to_s, value]] unless key.to_s == "data" && value.is_a?(Hash)

          value.map { |name, data| ["data-#{name.to_s.tr("_", "-")}", data] }
        end
      end
    end

    # Choices.js combobox over a native <select>. data-controller="stimulus-select".
    # The select controller finds its own <select>, so no input target is emitted.
    class StimulusSelectInput < CollectionSelectInput
      include ::StimulusWidgets::SimpleForm::WrapperMount

      private

      def widget_identifier
        "stimulus-select"
      end

      def target?
        false
      end
    end
  end
end
