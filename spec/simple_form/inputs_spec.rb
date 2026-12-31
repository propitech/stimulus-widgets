# frozen_string_literal: true

require "spec_helper"

# The invariant these inputs exist to guarantee: `data-controller` lands on the
# SimpleForm wrapper (the element flatpickr/Choices never move), and — for the
# date/time pickers — `data-<id>-target="input"` lands on the field. A controller
# on the moved element would loop and hang the browser (PRO-992), so every
# example also asserts the input itself carries no `data-controller`.
RSpec.describe "SimpleForm stimulus-widgets inputs" do
  describe "as: :datepicker" do
    subject(:form) { render_input(:starts_on, as: :datepicker) }

    it "mounts the controller on the wrapper, not the input", :aggregate_failures do
      expect(form.at_css("div[data-controller='datepicker']")).not_to be_nil
      input = form.at_css("input[type='text']")
      expect(input["data-controller"]).to be_nil
      expect(input["data-datepicker-target"]).to eq("input")
    end

    it "renders a text input with autocomplete off", :aggregate_failures do
      input = form.at_css("input[type='text']")
      expect(input["type"]).to eq("text")
      expect(input["autocomplete"]).to eq("off")
    end

    it "keeps caller-supplied wrapper_html data (Stimulus values) via deep_merge" do
      data = { datepicker_date_format_value: "d/m/Y" }
      form = render_input(:starts_on, as: :datepicker, wrapper_html: { data: })
      wrapper = form.at_css("div[data-controller='datepicker']")
      expect(wrapper["data-datepicker-date-format-value"]).to eq("d/m/Y")
    end

    it "keeps caller-supplied wrapper_html data via deep_merge" do
      form = render_input(:starts_on, as: :datepicker,
                                      wrapper_html: { data: { turbo_permanent: true } })
      wrapper = form.at_css("div[data-controller='datepicker']")
      expect(wrapper["data-turbo-permanent"]).to eq("true")
    end
  end

  describe "as: :timepicker" do
    subject(:form) { render_input(:opens_at, as: :timepicker) }

    it "mounts the controller on the wrapper, not the input", :aggregate_failures do
      expect(form.at_css("div[data-controller='timepicker']")).not_to be_nil
      input = form.at_css("input[type='text']")
      expect(input["data-controller"]).to be_nil
      expect(input["data-timepicker-target"]).to eq("input")
    end

    it "carries a caller-supplied increment value" do
      form = render_input(:opens_at, as: :timepicker,
                                     wrapper_html: { data: { timepicker_increment_value: 15 } })
      wrapper = form.at_css("div[data-controller='timepicker']")
      expect(wrapper["data-timepicker-increment-value"]).to eq("15")
    end

    it "keeps caller-supplied input_html data beside the input target", :aggregate_failures do
      form = render_input(:opens_at, as: :timepicker,
                                     input_html: { data: { action: "change->lesson#check" } })
      input = form.at_css("input[type='text']")
      expect(input["data-action"]).to eq("change->lesson#check")
      expect(input["data-timepicker-target"]).to eq("input")
    end

    describe "the field's value" do
      let(:half_past_nine) { Time.utc(2000, 1, 1, 9, 30) }
      let(:saved) { DummyRecord.new(opens_at: half_past_nine) }

      def field_value(record, **opts)
        form = render_input(:opens_at, as: :timepicker, record:, **opts)
        form.at_css("input[type='text']")["value"]
      end

      it "shows a saved time as hours and minutes" do
        expect(field_value(saved)).to eq("09:30")
      end

      it "writes an afternoon time on the 24-hour clock" do
        record = DummyRecord.new(opens_at: Time.utc(2000, 1, 1, 14, 30))

        expect(field_value(record)).to eq("14:30")
      end

      it "shows the cast time of a record loaded from the database" do
        record = CastRecord.new(opens_at: half_past_nine,
                                opens_at_before_type_cast: "2000-01-01 09:30:00",
                                opens_at_came_from_user: false)

        expect(field_value(record)).to eq("09:30")
      end

      it "takes the hours from the cast time, not from the time that was assigned" do
        assigned = Time.new(2000, 1, 1, 12, 30, 0, "+03:00")
        record = CastRecord.new(opens_at: half_past_nine, opens_at_before_type_cast: assigned,
                                opens_at_came_from_user: true)

        expect(field_value(record)).to eq("09:30")
      end

      it "stays empty for a record with no time" do
        expect(field_value(DummyRecord.new)).to be_nil
      end

      it "stays empty for a form with no record" do
        expect(field_value(:search)).to be_nil
      end

      it "keeps the text a user typed" do
        record = CastRecord.new(opens_at: half_past_nine, opens_at_before_type_cast: "9h30",
                                opens_at_came_from_user: true)

        expect(field_value(record)).to eq("9h30")
      end

      it "lets the caller's value win" do
        expect(field_value(saved, input_html: { value: "10:00" })).to eq("10:00")
      end

      it "lets a string-keyed value from the caller win" do
        expect(field_value(saved, input_html: { "value" => "10:00" })).to eq("10:00")
      end

      it "keeps the field empty when the caller passes a nil value" do
        expect(field_value(saved, input_html: { value: nil })).to be_nil
      end

      [
        { data: { timepicker_date_format_value: "h:i K" } },
        { data: { "timepicker-date-format-value": "h:i K" } },
        { "data" => { "timepicker_date_format_value" => "H:i" } },
        { "data-timepicker-date-format-value": "h:i K" },
        { "data-timepicker-date-format-value" => "h:i K" }
      ].each do |wrapper_html|
        it "changes no value when the wrapper sets a format as #{wrapper_html}" do
          expect(field_value(saved, wrapper_html: wrapper_html.dup))
            .to eq("2000-01-01 09:30:00 UTC")
        end
      end

      it "shows the saved time when the caller passes a nil wrapper_html" do
        expect(field_value(saved, wrapper_html: nil)).to eq("09:30")
      end

      it "still shows the saved time when the wrapper's format is nil" do
        wrapper_html = { data: { timepicker_date_format_value: nil } }

        expect(field_value(saved, wrapper_html:)).to eq("09:30")
      end
    end
  end

  describe "as: :stimulus_select" do
    subject(:form) do
      render_input(:studio_id, as: :stimulus_select, collection: ["Studio A", "Studio B"])
    end

    it "mounts the controller on the wrapper and emits no input target", :aggregate_failures do
      expect(form.at_css("div[data-controller='stimulus-select']")).not_to be_nil
      select = form.at_css("select")
      expect(select["data-controller"]).to be_nil
      expect(select["data-stimulus-select-target"]).to be_nil
    end

    it "renders the collection as a native <select> the controller enhances" do
      expect(form.css("select option").map(&:text)).to include("Studio A", "Studio B")
    end
  end
end
