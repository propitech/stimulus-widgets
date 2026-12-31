# frozen_string_literal: true

require "spec_helper"

RSpec.describe "stimulus_widgets.gemspec" do
  let(:gemspec) do
    Gem::Specification.load(File.expand_path("../stimulus_widgets.gemspec", __dir__))
  end
  let(:files) { gemspec.files }

  it "lets the gem be pushed to no gem server" do
    expect(gemspec.metadata["allowed_push_host"]).to(
      eq("https://never-published.invalid"),
      "the gem is never published, and without this key or with a real server there " \
      "`gem push` sends it: keep the key and a .invalid host, which never resolves"
    )
  end

  it "ships USAGE.md" do
    expect(files).to include("USAGE.md")
  end

  it "ships nothing under bin/ or spec/" do
    expect(files.grep(%r{\A(bin|spec)/})).to be_empty
  end
end
