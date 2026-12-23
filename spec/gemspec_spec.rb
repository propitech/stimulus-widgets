# frozen_string_literal: true

require "spec_helper"

RSpec.describe "stimulus_widgets.gemspec" do
  let(:files) do
    Gem::Specification.load(File.expand_path("../stimulus_widgets.gemspec", __dir__)).files
  end

  it "ships USAGE.md" do
    expect(files).to include("USAGE.md")
  end

  it "ships nothing under bin/ or spec/" do
    expect(files.grep(%r{\A(bin|spec)/})).to be_empty
  end
end
